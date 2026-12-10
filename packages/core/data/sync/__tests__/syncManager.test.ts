import type { LifecycleHandlers, LifecycleSource } from '../lifecycle';
import { SyncManager, SyncTargets } from '../syncManager';

class FakeLifecycle implements LifecycleSource {
  handlers: LifecycleHandlers | null = null;
  foreground = true;
  connectivity: boolean | null = null;
  isForeground = () => this.foreground;
  currentConnectivity = async () => this.connectivity;
  subscribe(h: LifecycleHandlers) {
    this.handlers = h;
    return () => {
      this.handlers = null;
    };
  }
}

function setup(opts: { restore?: () => Promise<boolean>; restoreTimeoutMs?: number; connectivity?: boolean | null } = {}) {
  const log: string[] = [];
  const repo = (name: string) => ({
    restoreFromCache: opts.restore ?? (async () => (log.push(`restore:${name}`), true)),
    resumeDeferredWork: () => log.push(`resume:${name}`),
  });
  const targets: SyncTargets = {
    socket: {
      start: () => log.push('socket.start'),
      pause: () => log.push('socket.pause'),
      resume: () => log.push('socket.resume'),
      setOnline: (o) => log.push(`socket.online:${o}`),
    },
    repositories: [repo('a'), repo('b')],
    persistence: [{ flush: async () => void log.push('flush') }],
    beforeConnect: async () => void log.push('alerts.load'),
  };
  const lifecycle = new FakeLifecycle();
  lifecycle.connectivity = opts.connectivity ?? null;
  let now = 1000;
  const sync = new SyncManager(lifecycle, targets, { restoreTimeoutMs: opts.restoreTimeoutMs, now: () => now });
  return { sync, lifecycle, log, setNow: (t: number) => (now = t), h: () => lifecycle.handlers! };
}

describe('SyncManager', () => {
  it('restores saved data and loads alert state before connecting', async () => {
    const { sync, log } = setup();
    const started = sync.start();
    expect(sync.status.get().restoring).toBe(true);
    await started;
    expect(log.indexOf('socket.start')).toBe(log.length - 1);
    expect(log).toEqual(expect.arrayContaining(['alerts.load', 'restore:a', 'restore:b']));
    expect(sync.status.get().restoring).toBe(false);
  });

  it('does not hold the connection back for slow storage', async () => {
    jest.useFakeTimers();
    try {
      const { sync, log } = setup({ restore: () => new Promise(() => {}), restoreTimeoutMs: 1500 });
      const started = sync.start();
      await jest.advanceTimersByTimeAsync(1500);
      await started;
      expect(log).toContain('socket.start');
    } finally {
      jest.useRealTimers();
    }
  });

  it('a failing restore still connects', async () => {
    const { sync, log } = setup({ restore: () => Promise.reject(new Error('corrupt')) });
    await sync.start();
    expect(log).toContain('socket.start');
  });

  it('offline: closes the socket, saves to device, records when; online: reconnects and runs deferred work', async () => {
    const { sync, log, h, setNow } = setup();
    await sync.start();
    log.length = 0;
    setNow(5000);
    h().onConnectivity(false);
    expect(sync.status.get()).toMatchObject({ online: false, offlineSince: 5000 });
    expect(sync.isOnline()).toBe(false);
    expect(log).toEqual(['socket.online:false', 'flush']);
    log.length = 0;
    h().onConnectivity(false); // repeated report: no-op
    expect(log).toEqual([]);
    h().onConnectivity(true);
    expect(sync.status.get()).toMatchObject({ online: true, offlineSince: null });
    expect(log).toEqual(['socket.online:true', 'resume:a', 'resume:b']);
  });

  it('background pauses and saves; foreground resumes (and stays offline if the network is still down)', async () => {
    const { sync, log, h } = setup();
    await sync.start();
    log.length = 0;
    h().onBackground();
    expect(sync.status.get().paused).toBe(true);
    expect(log).toEqual(['socket.pause', 'flush']);
    h().onConnectivity(false);
    log.length = 0;
    h().onForeground();
    expect(sync.status.get().paused).toBe(false);
    expect(log).toEqual(['socket.resume', 'socket.online:false']);
  });

  it('offline at launch: shows saved data without attempting a connection, connects when online', async () => {
    const { sync, log, h } = setup({ connectivity: false });
    await sync.start();
    // setOnline(false) lands before start(), so the socket starts in its offline state and never dials.
    expect(log.indexOf('socket.online:false')).toBeLessThan(log.indexOf('socket.start'));
    expect(sync.status.get()).toMatchObject({ online: false, offlineSince: 1000 });
    log.length = 0;
    h().onConnectivity(true);
    expect(log).toEqual(['socket.online:true', 'resume:a', 'resume:b']);
  });

  it('stop() flushes, unsubscribes and ignores later events', async () => {
    const { sync, log, lifecycle } = setup();
    await sync.start();
    const handlers = lifecycle.handlers!;
    log.length = 0;
    await sync.stop();
    expect(log).toEqual(['flush']);
    expect(lifecycle.handlers).toBeNull();
    handlers.onConnectivity(false);
    handlers.onBackground();
    expect(log).toEqual(['flush']);
  });

  it('stop() during start never connects', async () => {
    const { sync, log } = setup();
    const started = sync.start();
    await sync.stop();
    await started;
    expect(log).not.toContain('socket.start');
  });
});
