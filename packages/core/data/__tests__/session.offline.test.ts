import { rawFills } from '../../testUtils/fixtures';
import { FakeApi, flush } from '../../testUtils/fakeApi';
import { FakeSocket } from '../../testUtils/fakeSocket';
import { memoryKV } from '../local/storage';
import type { SocketFactory } from '../remote/wsClient';
import { Session } from '../session';
import type { LifecycleHandlers, LifecycleSource } from '../sync/lifecycle';

const WALLET = { label: 'Trader 1', address: '0xf5d81a135f756ca16544e53c20fc20643ec3ad53' };
const PROFILE = { id: 'demo-a', name: 'Avery (demo)' };

const sessions: Session[] = [];
afterEach(() => sessions.splice(0).forEach((s) => s.dispose()));

function harness(kv = memoryKV()) {
  const api = new FakeApi();
  const sockets: FakeSocket[] = [];
  const socketFactory: SocketFactory = () => {
    const s = new FakeSocket();
    sockets.push(s);
    return s as never;
  };
  let handlers: LifecycleHandlers | null = null;
  const lifecycle: LifecycleSource = {
    isForeground: () => true,
    subscribe: (h) => {
      handlers = h;
      return () => (handlers = null);
    },
  };
  const session = new Session(PROFILE, [WALLET], { api, kv, socketFactory, lifecycle, notifyDelayMs: 0, cacheWriteDelayMs: 10 });
  sessions.push(session);
  const repo = session.repository(WALLET.address)!;
  return { kv, api, session, repo, sockets, socket: () => sockets[sockets.length - 1], lifecycle: () => handlers! };
}

describe('Session offline-first', () => {
  it('a new session shows saved trades before the network answers, then backfills', async () => {
    const first = harness();
    await first.session.start();
    first.socket().open();
    const hist = rawFills(50, 100_000);
    first.socket().msg({ channel: 'userFills', data: { isSnapshot: true, user: WALLET.address, fills: hist.slice(0, 2) } });
    first.repo.ensureHistory();
    first.api.last().resolve(hist);
    await flush();
    expect(first.repo.state.get().fills).toHaveLength(50);
    first.lifecycle().onBackground(); // app may be killed now: everything is flushed
    await flush();
    first.session.dispose();
    await flush();

    const second = harness(first.kv);
    await second.session.start();
    // Socket created but not open yet: the saved list is already on screen.
    expect(second.socket().readyState).toBe(0);
    const s = second.repo.state.get();
    expect(s.fills).toHaveLength(50);
    expect(s.cachedAt).not.toBeNull();
    expect(s.history).toBe('loaded');

    second.socket().open();
    second.socket().msg({ channel: 'userFills', data: { isSnapshot: true, user: WALLET.address, fills: rawFills(1, 200_000) } });
    expect(second.api.last()).toMatchObject({ type: 'userFillsByTime', startTime: 100_000 });
    second.api.last().resolve(rawFills(3, 150_000));
    await flush();
    expect(second.repo.state.get()).toMatchObject({ sync: 'synced', cachedAt: null });
    expect(second.repo.state.get().fills).toHaveLength(54);
    second.session.dispose();
  });

  it('going offline keeps the data, closes the socket, and defers requests until the network returns', async () => {
    const h = harness();
    await h.session.start();
    h.socket().open();
    h.socket().msg({ channel: 'userFills', data: { isSnapshot: true, user: WALLET.address, fills: rawFills(5, 100_000) } });
    h.lifecycle().onConnectivity(false);
    expect(h.session.socket.status.get().state).toBe('offline');
    expect(h.session.sync.status.get().online).toBe(false);
    expect(h.repo.state.get().fills).toHaveLength(5);
    h.repo.ensureHistory();
    expect(h.api.calls).toHaveLength(0);

    h.lifecycle().onConnectivity(true);
    expect(h.session.socket.status.get().state).toBe('connecting');
    // History waits for the live subscription (so REST and stream overlap), then loads.
    h.socket().open();
    h.socket().msg({ channel: 'userFills', data: { isSnapshot: true, user: WALLET.address, fills: rawFills(5, 101_000) } });
    expect(h.api.last().type).toBe('userFills');
    h.session.dispose();
  });

  it('saved trades are per profile', async () => {
    const a = harness();
    await a.session.start();
    a.socket().open();
    a.socket().msg({ channel: 'userFills', data: { isSnapshot: true, user: WALLET.address, fills: rawFills(5, 100_000) } });
    a.session.dispose();
    await flush();
    const other = new Session({ id: 'demo-b', name: 'Blake (demo)' }, [WALLET], {
      api: new FakeApi(),
      kv: a.kv,
      socketFactory: () => new FakeSocket() as never,
      lifecycle: { isForeground: () => true, subscribe: () => () => {} },
      notifyDelayMs: 0,
    });
    sessions.push(other);
    await other.start();
    expect(other.repository(WALLET.address)!.state.get().fills).toHaveLength(0);
    other.dispose();
  });
});
