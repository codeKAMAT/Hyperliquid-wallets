/**
 * Wake Academy: a short course on trading perpetuals, written for people who already watch
 * markets and want the mechanics straight. Every lesson ends with one question and a link into
 * the product, so reading turns into doing (learning by retrieval and practice).
 */
export type Block =
  | { readonly kind: 'p'; readonly text: string }
  | { readonly kind: 'h'; readonly text: string }
  | { readonly kind: 'list'; readonly items: readonly string[] }
  | { readonly kind: 'example'; readonly title: string; readonly rows: readonly (readonly [string, string])[]; readonly note?: string }
  | { readonly kind: 'note'; readonly tone: 'idle' | 'warn'; readonly title: string; readonly text: string };

export interface Quiz {
  readonly question: string;
  readonly options: readonly string[];
  readonly answer: number;
  readonly why: string;
}

export interface Lesson {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly minutes: number;
  readonly body: readonly Block[];
  readonly takeaways: readonly string[];
  readonly quiz: Quiz;
  readonly practice?: { readonly label: string; readonly path: string };
}

export interface Module {
  readonly id: string;
  readonly title: string;
  readonly blurb: string;
  readonly lessons: readonly Lesson[];
}

export const MODULES: readonly Module[] = [
  {
    id: 'perps',
    title: 'Perpetuals from zero',
    blurb: 'What you are actually trading, and why its price stays close to the real thing.',
    lessons: [
      {
        slug: 'what-is-a-perp',
        title: 'What a perpetual future is',
        summary: 'A contract on a price, with no expiry date, settled in USDC.',
        minutes: 4,
        body: [
          { kind: 'p', text: 'A perpetual future (a "perp") is an agreement about a price, not the thing itself. Go long and you gain when the price rises; go short and you gain when it falls. You never receive bitcoin, a share of NVIDIA or an ounce of gold: profits and losses settle in USDC.' },
          { kind: 'p', text: 'Ordinary futures expire on a date, and their price converges on the underlying at expiry. Perpetuals never expire. Instead, a small periodic payment between longs and shorts, called funding, keeps the perp’s price tethered to an index of the real market. Module 3 covers funding properly.' },
          { kind: 'h', text: 'Why traders use them' },
          {
            kind: 'list',
            items: [
              'Shorting is as easy as buying: no borrowing, no locate.',
              'Leverage: you post margin, a fraction of the position’s value.',
              'One account, one collateral (USDC), every market: crypto, stocks, indices, commodities, FX.',
              'Hyperliquid runs them on a fully on-chain order book, so every fill is public. That is what lets Wake follow wallets at all.',
            ],
          },
          { kind: 'note', tone: 'idle', title: 'In Wake', text: 'Every market in the terminal is a perpetual. The paper account settles in simulated USDC exactly the way a real one settles in USDC.' },
        ],
        takeaways: ['A perp tracks a price; you never own the asset.', 'No expiry: funding keeps it anchored instead.', 'PnL settles in USDC, long or short.'],
        quiz: {
          question: 'You hold a long BTC perpetual. What do you own?',
          options: ['Bitcoin, held in custody for you', 'A claim on BTC’s price move, settled in USDC', 'A futures contract that expires on Friday'],
          answer: 1,
          why: 'A perp is a contract on the price. Gains and losses arrive in USDC, and there is no expiry.',
        },
        practice: { label: 'Open the terminal', path: '/trade/BTC' },
      },
      {
        slug: 'long-and-short',
        title: 'Long and short, with numbers',
        summary: 'How profit and loss are computed, so the ticket never surprises you.',
        minutes: 4,
        body: [
          { kind: 'p', text: 'Profit and loss on a perp is size times price change. Size is in units of the asset; Wake also shows it in dollars (notional = size × price).' },
          { kind: 'example', title: 'A long', rows: [['Buy', '0.10 BTC at $100,000'], ['Notional', '$10,000'], ['BTC rises to', '$103,000'], ['PnL', '0.10 × $3,000 = +$300']] },
          { kind: 'example', title: 'A short', rows: [['Sell', '20 SOL at $200'], ['Notional', '$4,000'], ['SOL falls to', '$190'], ['PnL', '20 × $10 = +$200']], note: 'A short gains as the price falls, by exactly as much as a long of the same size would lose.' },
          { kind: 'p', text: 'Notice what is missing: leverage. Leverage changes how much margin you post, not how PnL is computed. A $10,000 position earns +$300 on a 3% move whether you posted $10,000 or $1,000.' },
        ],
        takeaways: ['PnL = size × price change (sign flips for shorts).', 'Notional = size × price.', 'Leverage changes your margin, not your PnL per move.'],
        quiz: {
          question: 'You short 2 ETH at $4,000 and close at $4,150. What is your PnL?',
          options: ['+$300', '−$300', '−$150'],
          answer: 1,
          why: 'The price rose $150 against a short of 2 ETH: 2 × −$150 = −$300.',
        },
        practice: { label: 'Try a short on ETH', path: '/trade/ETH' },
      },
      {
        slug: 'mark-oracle-last',
        title: 'Mark, oracle and last price',
        summary: 'Three prices on every screen, and which one can liquidate you.',
        minutes: 3,
        body: [
          { kind: 'p', text: 'The last price is where the most recent trade printed. It can spike on a single large order. The oracle price is an index of the underlying market, published by validators (for builder-deployed markets, by the venue’s own oracle).' },
          { kind: 'p', text: 'The mark price blends the two into a value that is hard to push around. Hyperliquid uses mark for unrealized PnL, margin checks and liquidations, so one wick on the order book cannot wipe out a position on its own.' },
          { kind: 'note', tone: 'idle', title: 'In Wake', text: 'The terminal shows the mark as the big number and the oracle in the stats strip. A gap between them is the premium, the same premium that drives funding.' },
        ],
        takeaways: ['Last = latest trade. Oracle = index of the real market.', 'Mark is what PnL and liquidation use.', 'Mark minus oracle is the premium.'],
        quiz: { question: 'Which price decides whether you are liquidated?', options: ['The last traded price', 'The mark price', 'Your entry price'], answer: 1, why: 'Liquidation checks use mark, which is designed to resist single-trade spikes.' },
      },
    ],
  },
  {
    id: 'leverage',
    title: 'Leverage and risk',
    blurb: 'Margin, liquidation worked through, and how to size a trade so one bad call is survivable.',
    lessons: [
      {
        slug: 'margin-and-leverage',
        title: 'Margin and leverage',
        summary: 'Margin × leverage = position. Isolated versus cross.',
        minutes: 4,
        body: [
          { kind: 'p', text: 'Margin is the collateral behind a position. Leverage is the ratio of the position’s value to that margin. Post $500 at 10× and you control a $5,000 position.' },
          { kind: 'example', title: 'The ticket, in Wake', rows: [['Margin', '$500'], ['Leverage', '10×'], ['Position value', '$5,000'], ['A 1% move', '±$50, or ±10% of your margin']] },
          { kind: 'h', text: 'Isolated and cross' },
          { kind: 'p', text: 'With isolated margin, each position has its own margin and can lose at most that. With cross margin, positions share the account’s balance: losses on one can draw on the whole account. Some builder-deployed markets are isolated-only, and the Wake paper account uses isolated margin everywhere, so the worst case on any trade is the margin you put behind it.' },
        ],
        takeaways: ['Position value = margin × leverage.', 'Leverage multiplies the effect of each move on your margin.', 'Isolated caps a position’s loss at its own margin.'],
        quiz: { question: 'You post $200 at 5×. The price moves 4% against you. What happens to your margin?', options: ['It falls 4%, to $192', 'It falls 20%, to $160', 'Nothing until you close'], answer: 1, why: 'A $1,000 position loses $40 on a 4% move: 20% of the $200 margin.' },
        practice: { label: 'See margin and size on the ticket', path: '/trade/BTC' },
      },
      {
        slug: 'liquidation',
        title: 'Liquidation, worked through',
        summary: 'The exact price at which a position is closed for you.',
        minutes: 5,
        body: [
          { kind: 'p', text: 'Every market has a maximum leverage. Hyperliquid sets the maintenance margin at half the initial margin at that maximum: 1.25% of notional on a 40× market, 5% on a 10× market. When a position’s equity falls to its maintenance margin, it is liquidated.' },
          { kind: 'p', text: 'For an isolated long, solving equity = maintenance gives: liquidation = entry × (1 − 1/leverage) ÷ (1 − maintenance rate). For a short: entry × (1 + 1/leverage) ÷ (1 + maintenance rate).' },
          { kind: 'example', title: 'BTC long at 10× on a 40× market', rows: [['Entry', '$100,000'], ['Maintenance rate', '1.25%'], ['Liquidation', '100,000 × 0.9 ÷ 0.9875 = $91,139'], ['Distance', '8.9% below entry']], note: 'At 20× the same trade liquidates at $96,203, under 4% away.' },
          { kind: 'note', tone: 'warn', title: 'Liquidation is the worst exit', text: 'You lose nearly all the margin. A stop loss placed before the liquidation price exits on your terms, with most of the margin intact.' },
        ],
        takeaways: ['Maintenance margin = half the initial margin at max leverage.', 'Higher leverage puts liquidation closer to entry.', 'A stop should always sit before liquidation.'],
        quiz: { question: 'Same entry and market: which position liquidates closer to entry?', options: ['5× long', '20× long', 'They liquidate at the same price'], answer: 1, why: 'More leverage means less margin per dollar of position, so a smaller move consumes it.' },
        practice: { label: 'Watch liquidation move as you change leverage', path: '/trade/ETH' },
      },
      {
        slug: 'sizing-and-stops',
        title: 'Sizing and stops',
        summary: 'Decide what you can lose first; the position size follows.',
        minutes: 4,
        body: [
          { kind: 'p', text: 'Professionals size from the stop, not from conviction. Pick where you are wrong (the stop), decide how much of the account you will risk if it hits (often 0.5–2%), and the position size falls out of the arithmetic.' },
          { kind: 'example', title: 'Risking 1% of a $10,000 account', rows: [['Risk budget', '$100'], ['Entry → stop', '$120 → $114 (5%)'], ['Position value', '$100 ÷ 5% = $2,000'], ['At 4× leverage', '$500 margin']] },
          { kind: 'p', text: 'Leverage then becomes a capital-efficiency choice, not a risk choice: the stop, not the leverage, caps the loss, provided the stop sits well before liquidation.' },
        ],
        takeaways: ['Risk per trade = distance to stop × position value.', 'Size from the stop; choose leverage second.', 'Keep the stop before liquidation, with room for slippage.'],
        quiz: { question: 'Your stop is 2% away and you will risk $60. What position value is that?', options: ['$1,200', '$3,000', '$6,000'], answer: 1, why: '$60 ÷ 2% = $3,000.' },
        practice: { label: 'Set a take profit and stop loss', path: '/trade/SOL' },
      },
    ],
  },
  {
    id: 'funding',
    title: 'Funding',
    blurb: 'The hourly payment that keeps perps honest, and what it says about positioning.',
    lessons: [
      {
        slug: 'why-funding',
        title: 'Why funding exists',
        summary: 'Longs pay shorts (or the reverse) every hour, in proportion to the premium.',
        minutes: 4,
        body: [
          { kind: 'p', text: 'With no expiry, something must pull a perp back toward its index. Funding is that force. When the perp trades above the oracle (a positive premium), longs pay shorts; below it, shorts pay longs. Paying makes holding the crowded side expensive, which nudges the price back.' },
          { kind: 'p', text: 'On Hyperliquid, funding is paid every hour. The rate is the premium plus a small interest component, capped so it cannot run away. Your payment is position value × hourly rate.' },
          { kind: 'example', title: 'A $20,000 long at +0.0013% per hour', rows: [['Per hour', '$20,000 × 0.0013% = $0.26'], ['Per day', '≈ $6.24'], ['Per year at that rate', '≈ 11.4% of notional']] },
          { kind: 'note', tone: 'idle', title: 'In Wake', text: 'The terminal shows the live rate, a countdown to the next payment, and the funding you would pay over the next 8 hours before you trade. Portfolio statements break funding out from realized PnL.' },
        ],
        takeaways: ['Positive funding: longs pay shorts. Negative: shorts pay longs.', 'Hyperliquid funds hourly.', 'Payment = position value × rate.'],
        quiz: { question: 'Funding is −0.002% per hour and you are short. You…', options: ['Pay funding', 'Receive funding', 'Neither: shorts never pay'], answer: 0, why: 'Negative funding means shorts pay longs. You are short, so you pay.' },
        practice: { label: 'See the funding countdown', path: '/trade/BTC' },
      },
      {
        slug: 'funding-as-signal',
        title: 'Reading funding as a signal',
        summary: 'Annualise it, compare it, and treat extremes as crowding.',
        minutes: 3,
        body: [
          { kind: 'p', text: 'Multiply an hourly rate by 24 × 365 to annualise it. Markets shows both. Annualised funding above roughly 30–50% tells you one side is paying heavily to stay in: crowded positioning that can unwind violently if the price turns.' },
          { kind: 'list', items: ['Persistent high positive funding: leveraged longs are crowded.', 'Deeply negative funding: shorts are crowded; squeezes start here.', 'Funding that flips sign quickly: positioning is changing.'] },
          { kind: 'note', tone: 'warn', title: 'A signal, not a trigger', text: 'Crowded trades can stay crowded for weeks. Funding tells you who is paying, not when they will stop.' },
        ],
        takeaways: ['APR = hourly rate × 24 × 365.', 'Extremes mean crowding, and crowding means fragility.', 'Use it with price, not instead of it.'],
        quiz: { question: 'An hourly funding of 0.01% annualises to about…', options: ['8.8%', '87.6%', '0.24%'], answer: 1, why: '0.01% × 24 × 365 ≈ 87.6% a year. Very crowded.' },
        practice: { label: 'Sort markets by extreme funding', path: '/markets' },
      },
    ],
  },
  {
    id: 'equities',
    title: 'Stocks, indices and commodities on-chain',
    blurb: 'Builder-deployed markets: what they track, when they are liquid, and what they are not.',
    lessons: [
      {
        slug: 'stock-perps',
        title: 'What a stock perp is',
        summary: 'A perpetual on a company’s share price: no shares, no dividends, no votes.',
        minutes: 4,
        body: [
          { kind: 'p', text: 'Hyperliquid lets builders deploy their own perp markets (HIP-3) on the same matching engine. The equities venue Wake reads, listed as xyz:NVDA, xyz:TSLA and so on, prices each market from an oracle tracking the underlying cash market.' },
          { kind: 'list', items: ['You trade the price, in USDC, long or short, with leverage.', 'You do not own shares: no dividends, no voting rights, no transfer to a broker.', 'Maximum leverage is lower than for BTC (10–20× on single stocks), and some markets, such as FX pairs and several indices, are isolated-only.', 'Each venue sets its own oracle, fees and open-interest caps.'] },
          { kind: 'note', tone: 'idle', title: 'In Wake', text: 'The terminal labels every equity market with its type (Stock, ETF, Index, Commodity, FX) and full name, and the Markets page filters by asset class.' },
        ],
        takeaways: ['Builder-deployed perps run on Hyperliquid’s engine.', 'You trade price exposure, not ownership.', 'Lower max leverage; some markets are isolated-only.'],
        quiz: { question: 'You are long xyz:AAPL when Apple pays a dividend. You receive…', options: ['The dividend, in USDC', 'Nothing: a perp carries no dividend', 'Extra AAPL tokens'], answer: 1, why: 'A perp tracks the price only. Dividends go to shareholders, and you are not one.' },
        practice: { label: 'Open NVDA in the terminal', path: '/trade/xyz%3ANVDA' },
      },
      {
        slug: 'market-hours',
        title: 'Market hours in a 24/7 market',
        summary: 'The perp never closes. Its anchor does.',
        minutes: 4,
        body: [
          { kind: 'p', text: 'US exchanges trade 9:30–16:00 New York time on weekdays. The perp trades every hour of every day. During the session the oracle follows a deep, liquid market; outside it, the oracle has little new to say, and the perp’s own order book does more of the price discovery.' },
          { kind: 'list', items: ['Regular hours: tightest spreads, price tightly anchored.', 'Pre-market and after hours: the cash market is thin; spreads widen.', 'Weekends and holidays: the perp moves on news while the stock cannot, so expect a gap to close at the next open.'] },
          { kind: 'example', title: 'The weekend gap', rows: [['Friday close', '$120.00'], ['Weekend perp trading', 'drifts to $123.50 on news'], ['Monday open', 'cash opens at $121.80; the perp converges']], note: 'A position held over the weekend can be right on the news and still lose to the convergence.' },
        ],
        takeaways: ['The perp is open 24/7; the cash market is not.', 'Liquidity and anchoring are best during US hours.', 'Weekend moves can partly reverse at the open.'],
        quiz: { question: 'When are spreads on a stock perp usually tightest?', options: ['Saturday afternoon', 'During regular US hours', 'Right after the US close'], answer: 1, why: 'That is when the underlying market is open and the oracle is best informed.' },
        practice: { label: 'Check the US session badge', path: '/trade/xyz%3ATSLA' },
      },
      {
        slug: 'indices-commodities-fx',
        title: 'Indices, commodities and FX',
        summary: 'One account for the S&P 500, gold, crude and the euro.',
        minutes: 3,
        body: [
          { kind: 'p', text: 'The same venue lists benchmarks (S&P 500, Nikkei 225, Nifty 50), sector and country ETFs, commodities (gold, silver, WTI and Brent crude, natural gas) and major currency pairs. Leverage limits differ: up to 50× on the S&P 500, the euro and the yen, 25× on gold and silver, 10–20× on single stocks.' },
          { kind: 'p', text: 'Broad indices and FX move less than single stocks, which is why venues allow more leverage on them. The risk per unit of leverage is lower, not absent.' },
        ],
        takeaways: ['Benchmarks, ETFs, commodities and FX share one USDC account.', 'Max leverage tracks typical volatility.', 'Lower volatility per unit, not zero.'],
        quiz: { question: 'Why does the S&P 500 perp allow more leverage than a single stock?', options: ['It never moves', 'It is usually less volatile', 'It has no funding'], answer: 1, why: 'Diversified indices usually move less than any one company, so a given margin covers more of a typical move.' },
        practice: { label: 'Browse indices and commodities', path: '/markets' },
      },
    ],
  },
  {
    id: 'smart-money',
    title: 'Following smart money',
    blurb: 'What a wallet’s trades tell you, what they do not, and how to copy without fooling yourself.',
    lessons: [
      {
        slug: 'reading-wallets',
        title: 'What a wallet’s fills tell you',
        summary: 'Size, timing and direction are visible. Intent is not.',
        minutes: 4,
        body: [
          { kind: 'p', text: 'Because Hyperliquid’s order book is on-chain, every fill from every address is public. Wake streams five wallets live and reads any other on demand: positions, entries, leverage and PnL history.' },
          { kind: 'list', items: ['A large long may be a hedge against something held elsewhere.', 'Market makers trade both sides all day; their fills are not views.', 'A profitable month can be one lucky trade. Look at drawdowns and consistency.', 'You see the fill, not the reason, the exit plan or the size of their other accounts.'] },
          { kind: 'note', tone: 'idle', title: 'In Wake', text: 'Wallet pages show return, drawdown, win rate and the asset mix. Discover ranks the public leaderboard by window, and the terminal shows which way your live desk leans on each market.' },
        ],
        takeaways: ['Fills are facts; intent is a guess.', 'Prefer consistency over one great month.', 'Watch for hedges and market makers.'],
        quiz: { question: 'A wallet bought $5M of BTC. What do you know for sure?', options: ['They expect BTC to rise', 'They bought $5M of BTC exposure', 'They will hold until it doubles'], answer: 1, why: 'The fill is the only fact. It could be a view, a hedge or a market-making leg.' },
        practice: { label: 'Explore the leaderboard', path: '/discover' },
      },
      {
        slug: 'copy-honestly',
        title: 'Copying without fooling yourself',
        summary: 'Scale, slippage, survivorship and a stop on the copy itself.',
        minutes: 5,
        body: [
          { kind: 'p', text: 'Copy trading in Wake scales a trader’s positions by your allocation over their account value, caps leverage, and re-syncs every 30 seconds. That is faithful to their exposure, but your result still differs from theirs.' },
          { kind: 'list', items: ['You enter later, at today’s price, not their entry.', 'Their small side bets fall below the $50 minimum and are skipped.', 'A leverage cap below theirs means less exposure, by design.', 'Leaderboards show survivors. Many traders with the same strategy are not on it.'] },
          { kind: 'p', text: 'So set a stop loss on the copy as a whole. If the copy loses, say, 20% of its allocation, Wake stops following and closes everything. You decide the worst case before the trader decides it for you.' },
        ],
        takeaways: ['Your fills differ from theirs: later entries, skipped dust, caps.', 'Past leaderboard results are survivorship-biased.', 'Put a stop loss on the copy, not just on trades.'],
        quiz: { question: 'You allocate $1,000 to a trader with a $100,000 account. They open a $20,000 long. You get…', options: ['A $20,000 long', 'A $200 long', 'Nothing until they close'], answer: 1, why: 'Scale = $1,000 ÷ $100,000 = 1%, so $20,000 becomes $200.' },
        practice: { label: 'Start a copy', path: '/copy' },
      },
      {
        slug: 'watchlists-alerts',
        title: 'Watchlists and alerts that matter',
        summary: 'Fewer, better signals beat a firehose.',
        minutes: 3,
        body: [
          { kind: 'p', text: 'The point of following wallets is to notice the trade you would have missed, not to stare at a tape. Group the addresses you trust into watchlists, then alert on the few events that change your plan: a large fill, a new position in a market you hold, or a big move in a coin you watch.' },
          { kind: 'list', items: ['Alert on size, not on every fill.', 'Route urgent alerts to push or Telegram; summaries to email.', 'Review and prune rules monthly; noise trains you to ignore alerts.'] },
        ],
        takeaways: ['Watchlists group wallets you trust.', 'Alert on events that change decisions.', 'Prune noisy rules.'],
        quiz: { question: 'Which alert is most likely to be useful?', options: ['Every fill from 40 wallets', 'Fills over $250k from three trusted wallets', 'Any price change in any market'], answer: 1, why: 'A narrow, high-signal rule is one you will act on.' },
        practice: { label: 'Create an alert rule', path: '/alerts/new' },
      },
    ],
  },
];

export const LESSONS: readonly (Lesson & { readonly module: Module; readonly index: number })[] = MODULES.flatMap((m) => m.lessons.map((l) => ({ ...l, module: m }))).map((l, index) => ({ ...l, index }));

export function findLesson(slug: string) {
  return LESSONS.find((l) => l.slug === slug);
}

export const GLOSSARY: readonly (readonly [term: string, definition: string])[] = [
  ['Allocation', 'In copy trading, the most margin a copy may use. Positions scale by allocation over the leader’s account value.'],
  ['Ask', 'The lowest price a seller will accept. Market buys fill against asks.'],
  ['Bid', 'The highest price a buyer will pay. Market sells fill against bids.'],
  ['Builder-deployed market (HIP-3)', 'A perp market deployed by a third party on Hyperliquid’s engine, with its own oracle and limits. Wake’s stocks and commodities come from one.'],
  ['Cross margin', 'Positions share the account balance as collateral, so a loss on one can draw on all of it.'],
  ['Drawdown', 'The fall from a peak in account value to a later low, as a percentage.'],
  ['Entry price', 'The average price at which a position was opened.'],
  ['Equity', 'Balance plus unrealized PnL: what the account is worth now.'],
  ['Funding', 'An hourly payment between longs and shorts that keeps a perp’s price near its index.'],
  ['Funding APR', 'The hourly funding rate annualised: rate × 24 × 365.'],
  ['Index price', 'A reference price for the underlying market, compiled from external sources.'],
  ['Initial margin', 'The collateral needed to open a position: position value ÷ leverage.'],
  ['Isolated margin', 'Each position has its own margin and can lose at most that amount.'],
  ['Leverage', 'Position value divided by the margin behind it.'],
  ['Limit order', 'An order to trade at a set price or better. It rests on the book until filled or cancelled.'],
  ['Liquidation', 'Forced closing of a position whose equity has fallen to its maintenance margin.'],
  ['Liquidation price', 'The mark price at which a position will be liquidated.'],
  ['Long', 'A position that gains when the price rises.'],
  ['Maintenance margin', 'The minimum equity a position must keep. On Hyperliquid, half the initial margin at the market’s maximum leverage.'],
  ['Mark price', 'A manipulation-resistant price used for unrealized PnL, margin and liquidations.'],
  ['Market order', 'An order that fills immediately against the best available prices on the book.'],
  ['Mid price', 'Halfway between the best bid and the best ask.'],
  ['Notional', 'The dollar value of a position: size × price.'],
  ['Open interest', 'The total value of all open positions in a market.'],
  ['Oracle price', 'The index price a venue publishes on-chain for a market.'],
  ['Order book', 'The live list of resting bids and asks at each price level.'],
  ['Paper trading', 'Simulated trading against real prices with no real money. Wake’s paper account is fee-free.'],
  ['Perpetual future', 'A futures contract with no expiry, kept near its index by funding.'],
  ['Premium', 'The gap between a perp’s price and its oracle, as a fraction. It drives funding.'],
  ['Price impact', 'How far a market order’s average fill is from the mark, because it consumes several book levels.'],
  ['Realized PnL', 'Profit or loss locked in by closing all or part of a position.'],
  ['Short', 'A position that gains when the price falls.'],
  ['Size', 'A position’s quantity in units of the asset.'],
  ['Slippage', 'The difference between the expected and actual fill price.'],
  ['Spread', 'The gap between the best ask and the best bid.'],
  ['Stop loss', 'An instruction to close a position if the price reaches a level against you.'],
  ['Take profit', 'An instruction to close a position if the price reaches a level in your favour.'],
  ['Unrealized PnL', 'Profit or loss on open positions at the current mark price.'],
  ['US session', 'Regular US exchange hours, 9:30–16:00 New York time, Monday to Friday.'],
  ['Win rate', 'The share of closed trades that made money. Meaningless without the size of wins and losses.'],
];
