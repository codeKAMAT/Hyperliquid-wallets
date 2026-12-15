import { extractPath, mapIncomingLink, parseWalletPath, sanitizeNextParam } from '../links';

const A = '0xf5d81a135f756ca16544e53c20fc20643ec3ad53';

describe('links', () => {
  it('maps the custom scheme to the wallet route, normalising case', () => {
    expect(mapIncomingLink(`walletdemo://wallets/${A}`)).toBe(`/wallets/${A}`);
    expect(mapIncomingLink(`walletdemo://wallets/${A.toUpperCase().replace('0X', '0x')}`)).toBe(`/wallets/${A}`);
    expect(mapIncomingLink(`walletdemo:///wallets/${A}/`)).toBe(`/wallets/${A}`);
    expect(mapIncomingLink(`/wallets/${A}`)).toBe(`/wallets/${A}`);
    expect(mapIncomingLink('walletdemo://')).toBe('/');
  });

  it('drops query strings so links cannot pick a profile or smuggle redirects', () => {
    expect(mapIncomingLink(`walletdemo://wallets/${A}?profile=demo-b&next=https://evil.example`)).toBe(`/wallets/${A}`);
    expect(mapIncomingLink('walletdemo://sign-in?next=https://evil.example')).toBe('/unsupported-link');
  });

  it('routes bad wallet links to the in-app error and everything else to not-found', () => {
    expect(mapIncomingLink('walletdemo://wallets/0x123')).toBe('/wallets/invalid');
    expect(mapIncomingLink('walletdemo://wallets/<script>')).toBe('/wallets/invalid');
    expect(mapIncomingLink('walletdemo://alerts')).toBe('/unsupported-link');
    expect(mapIncomingLink('https://evil.example/wallets/x/y')).toBe('/unsupported-link');
  });

  it('only accepts in-app paths as post-sign-in destinations', () => {
    expect(sanitizeNextParam(`/wallets/${A}`)).toBe(`/wallets/${A}`);
    expect(sanitizeNextParam(`/wallets/${A.toUpperCase().replace('0X', '0x')}/`)).toBe(`/wallets/${A}`);
    expect(sanitizeNextParam('https://evil.example')).toBeNull();
    expect(sanitizeNextParam('//evil.example')).toBeNull();
    expect(sanitizeNextParam('/settings/billing')).toBe('/settings/billing');
    expect(sanitizeNextParam('/account/')).toBe('/account');
    expect(sanitizeNextParam('/wallets/0x123')).toBeNull();
    expect(sanitizeNextParam('/sign-in')).toBeNull();
    expect(sanitizeNextParam('/a/../b')).toBeNull();
    expect(sanitizeNextParam('/Account')).toBeNull();
    expect(sanitizeNextParam('/x?next=https://evil.example')).toBeNull();
    expect(sanitizeNextParam(['/wallets/' + A])).toBeNull();
    expect(sanitizeNextParam(undefined)).toBeNull();
  });

  it('keeps parameterised deep links so sign-in returns to them', () => {
    expect(sanitizeNextParam('/markets/ETH')).toBe('/markets/ETH');
    expect(sanitizeNextParam('/markets/kPEPE')).toBe('/markets/kPEPE');
    expect(sanitizeNextParam('/watchlists/wl_m4k2a')).toBe('/watchlists/wl_m4k2a');
    expect(sanitizeNextParam('/settings/invoices/inv_202612')).toBe('/settings/invoices/inv_202612');
    expect(sanitizeNextParam(`/wallets/${A.toUpperCase().replace('0X', '0x')}/alert`)).toBe(`/wallets/${A}/alert`);
    expect(sanitizeNextParam(`/wallets/${A}/delete`)).toBeNull();
    expect(sanitizeNextParam('/markets/ETH.evil')).toBeNull();
    expect(sanitizeNextParam('/markets/%2F%2Fevil')).toBeNull();
    expect(sanitizeNextParam('/markets/_x')).toBeNull();
  });

  it('parses paths strictly', () => {
    expect(parseWalletPath(`/wallets/${A}/extra`)).toBeNull();
    expect(extractPath('https://localhost:8081/wallets/abc?x=1#y')).toBe('/wallets/abc');
  });
});
