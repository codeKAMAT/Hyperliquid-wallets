import { type KV, memoryKV, storageKeys } from '../../data/local/storage';
import { AnnouncementController, NEW_UI_ANNOUNCEMENT, NEW_UI_URL } from '../newUiAnnouncement';

const KEY = storageKeys.newUiAnnouncement;

describe('new UI announcement', () => {
  it('shows on a device that has never dismissed it', async () => {
    const c = new AnnouncementController(memoryKV());
    expect(c.phase.get()).toBe('pending');
    await expect(c.load()).resolves.toBe('visible');
  });

  it('stays hidden once dismissed on this device', async () => {
    const c = new AnnouncementController(memoryKV({ [KEY]: 'dismissed' }));
    await expect(c.load()).resolves.toBe('dismissed');
  });

  it('remembers a dismissal for the next launch', async () => {
    const kv = memoryKV();
    const first = new AnnouncementController(kv);
    await first.load();
    first.dismiss();
    expect(first.phase.get()).toBe('dismissed');
    await Promise.resolve();
    expect(kv.data.get(KEY)).toBe('dismissed');
    await expect(new AnnouncementController(kv).load()).resolves.toBe('dismissed');
  });

  it('does not reappear when a slow read finishes after the user dismissed it', async () => {
    let release: (v: Record<string, string | null>) => void = () => undefined;
    const slow: KV = {
      getMany: () => new Promise((r) => (release = r)),
      set: async () => undefined,
      remove: async () => undefined,
    };
    const c = new AnnouncementController(slow);
    const loading = c.load();
    c.dismiss();
    release({ [KEY]: null });
    await expect(loading).resolves.toBe('dismissed');
  });

  it('shows rather than hides when storage fails, and dismissing never throws', async () => {
    const broken: KV = {
      getMany: async () => {
        throw new Error('quota');
      },
      set: async () => {
        throw new Error('quota');
      },
      remove: async () => undefined,
    };
    const c = new AnnouncementController(broken);
    await expect(c.load()).resolves.toBe('visible');
    expect(() => c.dismiss()).not.toThrow();
    expect(c.phase.get()).toBe('dismissed');
  });

  it('reserves bottom space only while the card is visible', async () => {
    const c = new AnnouncementController(memoryKV());
    c.setInset(180);
    expect(c.inset.get()).toBe(0);
    await c.load();
    c.setInset(180.4);
    expect(c.inset.get()).toBe(180);
    c.dismiss();
    expect(c.inset.get()).toBe(0);
  });

  it('links to the new UI over HTTPS and keeps the pitch short', () => {
    expect(NEW_UI_URL).toMatch(/^https:\/\//);
    expect(NEW_UI_ANNOUNCEMENT.features.length).toBeGreaterThanOrEqual(3);
    expect(NEW_UI_ANNOUNCEMENT.features.length).toBeLessThanOrEqual(5);
  });
});
