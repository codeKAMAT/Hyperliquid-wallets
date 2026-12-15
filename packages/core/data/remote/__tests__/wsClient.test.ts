import { HlSocket, SocketFactory } from '../wsClient';
import { FakeSocket } from '../../../testUtils/fakeSocket';

const U = ['0xf5d81a135f756ca16544e53c20fc20643ec3ad53', '0xc926ddba8b7617dbc65712f20cf8e1b58b8598d3'];

function setup() {
  const sockets: FakeSocket[] = [];
  const factory: SocketFactory = () => {
    const s = new FakeSocket();
    sockets.push(s);
    return s as never;
  };
  const events: string[] = [];
  const sock = new HlSocket(U, {
    onFills: (user, fills, snap) => events.push(`${snap ? 'snap' : 'live'}:${user.slice(0, 6)}:${fills.length}`),
    onDisconnected: () => events.push('disconnected'),
  }, factory);
  return { sock, sockets, events, current: () => sockets[sockets.length - 1] };
}

describe('HlSocket', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('subscribes every wallet on open and marks it live on its snapshot', () => {
    const { sock, current, events } = setup();
    sock.start();
    current().open();
    expect(current().sent).toEqual(U.map((user) => ({ method: 'subscribe', subscription: { type: 'userFills', user, aggregateByTime: false } })));
    current().msg({ channel: 'userFills', data: { isSnapshot: true, user: U[0], fills: [{}, {}] } });
    current().msg({ channel: 'userFills', data: { user: U[0], fills: [{}] } });
    expect(events).toEqual(['snap:0xf5d8:2', 'live:0xf5d8:1']);
    expect(sock.status.get().subs[U[0]]).toBe('live');
    expect(sock.status.get().subs[U[1]]).toBe('pending');
  });

  it('ignores malformed frames, unknown users and the duplicate-subscription error', () => {
    const { sock, current, events } = setup();
    sock.start();
    current().open();
    current().msg('not json');
    current().msg({ channel: 'userFills', data: { user: '0xabc', fills: [] } });
    current().msg({ channel: 'userFills', data: { user: U[0], fills: 'x' } });
    current().msg({ channel: 'error', data: 'Already subscribed: {...}' });
    expect(events).toEqual([]);
    expect(sock.status.get().lastError).toBeNull();
  });

  it('reconnects with backoff, re-subscribes, and ignores the old socket', () => {
    const { sock, sockets, current, events } = setup();
    sock.start();
    current().open();
    const old = current();
    old.drop();
    expect(events).toContain('disconnected');
    expect(sock.status.get().state).toBe('waiting');
    expect(sockets).toHaveLength(1);
    jest.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    current().open();
    expect(current().sent).toHaveLength(2);
    old.msg({ channel: 'userFills', data: { isSnapshot: true, user: U[0], fills: [] } }); // stale socket
    expect(events.filter((e) => e.startsWith('snap'))).toHaveLength(0);
  });

  it('grows the delay while connections keep failing', () => {
    const { sock, current } = setup();
    sock.start();
    const delays: number[] = [];
    for (let i = 0; i < 4; i++) {
      current().drop();
      const st = sock.status.get();
      delays.push(st.nextRetryAt! - Date.now());
      jest.advanceTimersByTime(st.nextRetryAt! - Date.now());
    }
    expect(delays[3]).toBeGreaterThan(delays[0]);
    expect(sock.status.get().attempt).toBe(4);
  });

  it('pauses without reconnecting and resumes on demand', () => {
    const { sock, sockets, current } = setup();
    sock.start();
    current().open();
    sock.pause();
    expect(current().closed).toBe(true);
    jest.advanceTimersByTime(120_000);
    expect(sockets).toHaveLength(1);
    sock.resume();
    expect(sockets).toHaveLength(2);
  });

  it('waits for the network instead of retrying while offline', () => {
    const { sock, sockets, current } = setup();
    sock.start();
    current().open();
    sock.setOnline(false);
    expect(sock.status.get().state).toBe('offline');
    jest.advanceTimersByTime(120_000);
    expect(sockets).toHaveLength(1);
    sock.setOnline(true);
    expect(sockets).toHaveLength(2);
  });

  it('pings to keep quiet connections alive and drops half-open sockets', () => {
    const { sock, sockets, current } = setup();
    sock.start();
    current().open();
    jest.advanceTimersByTime(30_000);
    expect(current().sent).toContainEqual({ method: 'ping' });
    jest.advanceTimersByTime(25);
    current().msg({ channel: 'pong' });
    expect(sock.telemetry()).toMatchObject({ messagesReceived: 1, rttMs: 25 });
    jest.advanceTimersByTime(30_000); // 30s since pong: still healthy
    expect(sockets).toHaveLength(1);
    jest.advanceTimersByTime(30_000); // 60s silence -> stale
    expect(sock.status.get().state).toBe('waiting');
  });

  it('stop() is terminal', () => {
    const { sock, sockets, current } = setup();
    sock.start();
    current().open();
    sock.stop();
    jest.advanceTimersByTime(120_000);
    sock.resume();
    sock.setOnline(true);
    expect(sockets).toHaveLength(1);
    expect(sock.status.get().state).toBe('stopped');
  });
});
