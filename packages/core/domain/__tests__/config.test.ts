import { WALLETS, parseWalletConfig } from '../config';

const addr = (n: number) => '0x' + n.toString(16).padStart(40, '0');

describe('wallet config', () => {
  it('ships the five assignment wallets, lowercased', () => {
    expect(WALLETS).toHaveLength(5);
    WALLETS.forEach((w) => expect(w.address).toMatch(/^0x[0-9a-f]{40}$/));
  });

  it('drops invalid/duplicate entries and caps at five, with warnings', () => {
    const { wallets, warnings } = parseWalletConfig({
      wallets: [
        { label: 'A', address: addr(1).toUpperCase().replace('0X', '0x') },
        { label: 'dup', address: addr(1) },
        { label: 'bad', address: '0x123' },
        ...[2, 3, 4, 5, 6].map((n) => ({ label: `W${n}`, address: addr(n) })),
      ],
    });
    expect(wallets.map((w) => w.label)).toEqual(['A', 'W2', 'W3', 'W4', 'W5']);
    expect(wallets[0].address).toBe(addr(1));
    expect(warnings).toHaveLength(3);
  });

  it('never throws on garbage', () => {
    expect(parseWalletConfig(null).wallets).toEqual([]);
    expect(parseWalletConfig({ wallets: 'x' }).warnings.length).toBe(1);
  });
});
