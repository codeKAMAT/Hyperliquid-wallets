import { createPaths } from '../paths';

const A = '0xF5d81a135f756ca16544e53c20fc20643ec3ad53';

describe('createPaths', () => {
  it('mounts the app at the root on native', () => {
    const p = createPaths('');
    expect(p.home).toBe('/');
    expect(p.wallet(A)).toBe(`/wallets/${A.toLowerCase()}`);
    expect(p.walletAlert(A)).toBe(`/wallets/${A.toLowerCase()}/alert`);
    expect(p.strip('/alerts')).toBe('/alerts');
    expect(p.signIn).toBe('/sign-in');
  });

  it('mounts the app under a base on web', () => {
    const p = createPaths('/app/');
    expect(p.home).toBe('/app');
    expect(p.alerts).toBe('/app/alerts');
    expect(p.to('settings/billing')).toBe('/app/settings/billing');
    expect(p.wallet(A)).toBe(`/app/wallets/${A.toLowerCase()}`);
    expect(p.signIn).toBe('/sign-in');
  });

  it('strips the base and rejects paths outside it', () => {
    const p = createPaths('/app');
    expect(p.strip('/app')).toBe('/');
    expect(p.strip('/app/')).toBe('/');
    expect(p.strip('/app/wallets/x')).toBe('/wallets/x');
    expect(p.strip('/apple')).toBeNull();
    expect(p.strip('/pricing')).toBeNull();
  });
});
