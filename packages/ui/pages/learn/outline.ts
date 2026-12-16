/**
 * The Academy's outline: module titles and blurbs only. The public site imports this rather than
 * the full course, so the lesson text stays in the Academy's own chunk.
 */
export interface ModuleOutline {
  readonly id: string;
  readonly title: string;
  readonly blurb: string;
}

export const OUTLINE: readonly ModuleOutline[] = [
  { id: 'perps', title: 'Perpetuals from zero', blurb: 'What you are actually trading, and why its price stays close to the real thing.' },
  { id: 'leverage', title: 'Leverage and risk', blurb: 'Margin, liquidation worked through, and how to size a trade so one bad call is survivable.' },
  { id: 'funding', title: 'Funding', blurb: 'The hourly payment that keeps perps honest, and what it says about positioning.' },
  { id: 'equities', title: 'Stocks, indices and commodities on-chain', blurb: 'Builder-deployed markets: what they track, when they are liquid, and what they are not.' },
  { id: 'smart-money', title: 'Following smart money', blurb: 'What a wallet’s trades tell you, what they do not, and how to copy without fooling yourself.' },
];
