export interface Params {supply:number;capital:number;reserve:number;whale:number;panic:number;cap:number;seed?:number}
export interface Rules {recovery:number;reserve:number;confidence:number;price:number}
export const DEFAULT_RULES: Rules={recovery:.99,reserve:1e-7,confidence:.18,price:.66};
type Holder={threshold:number;s:number};
type LP={threshold:number;shares:number;allocation:number};
type Arbitrageur={threshold:number;weight:number;usd:number;v:number};
export interface Day {
  day:number;seed:number; agents:{retail:Holder[];whale:Holder[];liquidity:LP[];arbitrage:Arbitrageur[]};
  marketS:number;redeemed:number;whaleRate:number;price:number;volatilePrice:number;capital:number;
  supply:number;volatileSupply:number;reserve:number;confidence:number;pool:number;tokenLoss:number;
  collapsed:boolean;retail:number;arbitrage:number;liquidity:number;whale:number;sales:number;
  buyback:number;burn:number;mint:number;unabsorbed:number;
}
export const MAX_DAYS = 100;
export const PARAMETERS: {key:Exclude<keyof Params,"seed">;label:string;symbol:string;min:number;max:number;step:number;unit:string}[] = [
  { key: 'supply', label: 'Cung stablecoin ban đầu', symbol: 'S₀', min: 100, max: 1000, step: 10, unit: 'triệu S' },
  { key: 'capital', label: 'Vốn hóa token hấp thụ', symbol: 'V₀', min: 200, max: 2000, step: 10, unit: 'triệu USD' },
  { key: 'reserve', label: 'Tỷ lệ quỹ dự trữ', symbol: 'R₀ / S₀', min: 0, max: 80, step: 1, unit: '%' },
  { key: 'whale', label: 'Cú sốc bán của cá voi', symbol: 'ω', min: 5, max: 50, step: 1, unit: '%' },
  { key: 'panic', label: 'Độ nhạy hoảng loạn', symbol: 'α', min: 0.1, max: 2, step: 0.1, unit: '' },
  { key: 'cap', label: 'Trần đúc / đốt mỗi ngày', symbol: 'κ', min: 5, max: 100, step: 1, unit: '%' },
];

const baseline = { supply: 500, capital: 1000, reserve: 40, whale: 10, panic: 0.5, cap: 25 };
export const PRESETS = [
  { id: 'stable', name: 'Thị trường ổn định', subtitle: 'Sốc 10% · Dự trữ 40%', params: baseline },
  { id: 'stress', name: 'Phục hồi chậm', subtitle: 'Sốc 25% · Dự trữ 20%', params: { ...baseline, reserve: 20, whale: 25, panic: 0.7, cap: 20 } },
  { id: 'collapse', name: 'Vòng xoáy Terra/LUNA', subtitle: 'Sốc 35% · Dự trữ 5%', params: { ...baseline, capital: 550, reserve: 5, whale: 35, panic: 1.9, cap: 20 } },
];

const clip = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
export const DEFAULT_SEED = 42;
export const POPULATION = { retail: 400, liquidity: 80, arbitrage: 15, whale: 5 };
export const ENSEMBLE_SIZE = 20;

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

function weightedGroup<T extends object>(size:number, rng:()=>number, median:number, makeWallet:(weight:number)=>T) {
  // A capped Pareto allocation avoids a single draw consuming an entire cohort.
  const weights = Array.from({length:size}, () => Math.min(12, (1-rng()) ** (-1/1.45)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map(weight => {
    const normal = Math.sqrt(-2*Math.log(1-rng())) * Math.cos(2*Math.PI*rng());
    return { threshold: median * Math.exp(.85 * normal), ...makeWallet(weight/total) };
  });
}

export function initialState(params:Params):Day {
  const seed = (params.seed ?? DEFAULT_SEED) >>> 0;
  const rng = mulberry32(seed);
  const agents = {
    retail: weightedGroup(POPULATION.retail, rng, .105, weight => ({ s: params.supply * .40 * weight })),
    whale: weightedGroup(POPULATION.whale, rng, 0, weight => ({ s: params.supply * .40 * weight })),
    liquidity: weightedGroup(POPULATION.liquidity, rng, .14, weight => ({ shares: weight, allocation: weight })),
    arbitrage: weightedGroup(POPULATION.arbitrage, rng, .041, weight => ({
      weight, usd: params.supply * .30 * weight, v: 100 * weight,
    })),
  };
  return {
    seed, agents, marketS: params.supply * .20, redeemed: 0, whaleRate: 0,
    day: 0, price: 1, volatilePrice: params.capital / 100, capital: params.capital,
    supply: params.supply, volatileSupply: 100, reserve: params.supply * params.reserve / 100,
    confidence: 1, pool: 1, tokenLoss: 0, collapsed: false,
    retail: 0, arbitrage: 0, liquidity: 0, whale: 0, sales: 0,
    buyback: 0, burn: 0, mint: 0, unabsorbed: 0,
  };
}

export function advance(prev:Day, params:Params, triggerWhale = false, rules=DEFAULT_RULES):Day {
  if (prev.day >= MAX_DAYS) return prev;
  const day = prev.day + 1;
  const gap = Math.max(0, 1 - prev.price);
  const panic = params.panic;
  const failure = 1 - prev.confidence;
  const contagion = prev.confidence < 0.5 ? (0.5 - prev.confidence) * 2 : 0;
  const rng = mulberry32(prev.seed ^ Math.imul(day, 0x9E3779B1));
  const jitter = () => .8 + .4*rng();
  const retailPressure = .30*gap + .018*failure + .72*panic*contagion;
  let selling = 0;
  let ordinarySales = 0;
  const retailWallets = prev.agents.retail.map(wallet => {
    if (wallet.s <= 1e-12 || retailPressure*jitter() < wallet.threshold) return wallet;
    const amount = wallet.s*(.26 + .28*rng());
    selling++;
    ordinarySales += amount;
    return {...wallet, s:wallet.s-amount};
  });

  const whaleBalance = prev.agents.whale.reduce((sum, wallet) => sum + wallet.s, 0);
  const wave = triggerWhale ? Math.min(whaleBalance, params.whale / 100 * prev.supply) : 0;
  const whales = wave > 0 ? prev.agents.whale.map(wallet => ({...wallet,
    s:wallet.s*(1-wave/whaleBalance),
  })) : prev.agents.whale;

  const lpPressure = .45*gap + .15*failure + .53*panic*contagion;
  let withdrawing = 0;
  const lpWallets = prev.agents.liquidity.map(wallet => {
    if (wallet.shares > .07*wallet.allocation && lpPressure*jitter() >= wallet.threshold) {
      withdrawing++;
      return {...wallet, shares: Math.max(.07*wallet.allocation, .74*wallet.shares)};
    }
    return {...wallet, shares: wallet.shares + .09*(wallet.allocation-wallet.shares)*prev.confidence};
  });
  const retail = selling / POPULATION.retail;
  const liquidity = withdrawing / POPULATION.liquidity;
  const pool = clip(lpWallets.reduce((sum, wallet) => sum + wallet.shares, 0), .07, 1);
  const sales = wave + ordinarySales;
  const cap = prev.supply * params.cap / 100;

  // Buybacks spend dollars at the previous quote (with a floor for execution);
  // they retire S units first and share the daily burn budget with arbitrage.
  const quote = Math.max(.15, prev.price);
  const backstop = prev.collapsed ? 0 : prev.supply * (.055 + .18 * gap);
  const buyback = Math.min(sales, cap, prev.reserve / quote, backstop);
  const reserve = Math.max(0, prev.reserve - buyback * quote);

  // Redemption is conditional on a below-peg quote. Mint 1 USD of V per S,
  // using the pre-trade V quote. Thin confidence reduces actual capacity.
  const offer = sales - buyback + prev.supply * gap * .20;
  const risk = .070*failure + .045*clip(1-prev.volatilePrice/(params.capital/100));
  const tradeRequests = prev.agents.arbitrage.map(wallet => {
    const hurdle = wallet.threshold*jitter() + risk;
    if (gap <= Math.max(.002, hurdle) || prev.collapsed || wallet.usd <= 1e-12) return 0;
    return Math.min(wallet.usd/prev.price, prev.supply*.08*wallet.weight);
  });
  const demand = tradeRequests.reduce((sum, amount) => sum+amount, 0);
  const redeemed = demand > 0 ? Math.max(0, Math.min(
    offer, cap - buyback, demand, prev.capital * .10 * prev.confidence, prev.marketS + sales - buyback,
  )) : 0;
  const arbitrage = redeemed > 0 ? tradeRequests.filter(amount => amount > 0).length / POPULATION.arbitrage : 0;
  const burned = buyback + redeemed;
  const mint = redeemed / Math.max(1e-9, prev.volatilePrice);
  const supply = prev.supply - burned;
  const volatileSupply = prev.volatileSupply + mint;
  const unabsorbed = Math.max(0, sales - burned);

  // Endogenous DEX pressure plus gradual mean reversion when trust holds.
  // Burn beyond today's sell flow buys inventory already in the market.
  const pressure = unabsorbed / Math.max(1e-9, prev.supply * pool);
  const repair = gap * .19 * prev.confidence * pool + Math.max(0, burned - sales) / Math.max(1e-9, prev.supply) * .38;
  const feedback = prev.collapsed ? .18 * prev.price : 0;
  const price = clip(prev.price + repair - .62 * pressure - feedback, 0, 1);

  // Dilution comes through V supply. Marked market value also reacts to
  // redemption-related selling and stressed sentiment.
  const capital = prev.capital * Math.exp(
    -1.45 * redeemed / Math.max(1e-9, prev.capital) - .10 * failure * clip(gap * 10) - .09 * liquidity - (prev.collapsed ? .22 : 0)
  );
  const volatilePrice = capital / volatileSupply;
  const tokenLoss = clip(1 - volatilePrice / Math.max(1e-9, prev.volatilePrice));
  const confidence = prev.collapsed ? 0 : clip(
    (prev.confidence + .055 * (1 - prev.confidence) * price) *
    Math.exp(-panic * (1.05 * (1 - price) + .85 * tokenLoss))
  );

  // Absorbing regime defined by exhausted backstop plus joint loss of
  // confidence and peg.  Days after crossing remain in collapse.
  const collapsed = prev.collapsed || (reserve < rules.reserve && confidence < rules.confidence && price < rules.price);
  // Allocate actual fills pro rata. S moves from wallets to market inventory on
  // sale and leaves inventory through burn. LP shares measure depth separately.
  const arbitrageWallets = redeemed > 0 ? prev.agents.arbitrage.map((wallet, i) => {
    const fill = tradeRequests[i]/demand;
    return {...wallet, usd:Math.max(0, wallet.usd-redeemed*fill*prev.price), v:wallet.v+mint*fill};
  }) : prev.agents.arbitrage;
  const agents = {retail:retailWallets, whale:whales, liquidity:lpWallets, arbitrage:arbitrageWallets};
  return { seed:prev.seed, agents, marketS:Math.max(0, prev.marketS + sales - burned),
    redeemed, whaleRate:wave>0?1:0, day, price, volatilePrice, capital, supply, volatileSupply, reserve,
    confidence, pool, tokenLoss, collapsed, retail, arbitrage, liquidity,
    whale: wave, sales, buyback, burn: burned, mint, unabsorbed };
}

export function runStudy(params:Params, days = MAX_DAYS, shockDays = [1], rules=DEFAULT_RULES) {
  let state = initialState(params);
  const shocks = new Set(shockDays);
  const path = [];
  for (let day = 0; day <= Math.min(days, MAX_DAYS); day++) {
    if (day > 0) state = advance(state, params, shocks.has(day), rules);
    path.push(state);
  }
  return path;
}

// Keep the price path and the first day that meets the collapse rule.
export function sampleStudy(params:Params, shockDays:number[], seed:number, rules=DEFAULT_RULES) {
  let state = initialState({...params, seed});
  const shocks = new Set(shockDays);
  const prices = [state.price];
  let collapseDay: number|null = null;
  let recoveryDay: number|null = null;
  const firstShock = Math.min(...shockDays);
  for (let day = 1; day <= MAX_DAYS; day++) {
    state = advance(state, params, shocks.has(day), rules);
    prices.push(state.price);
    if (day>=firstShock && state.price>=rules.recovery && recoveryDay===null) recoveryDay=day;
    if (state.collapsed && collapseDay === null) collapseDay = day;
  }
  return {seed, prices, collapseDay, recoveryDay, collapsed:state.collapsed};
}

export function summarizeSamples(samples:ReturnType<typeof sampleStudy>[]) {
  const percentile = (values:number[], q:number) => {
    const index = (values.length - 1)*q;
    const low = Math.floor(index);
    return values[low] + (values[Math.ceil(index)]-values[low])*(index-low);
  };
  const series = samples[0].prices.map((_, day) => {
    const prices = samples.map(sample => sample.prices[day]).sort((a,b) => a-b);
    return {day, mean:prices.reduce((sum, price) => sum+price, 0)/prices.length,
      band:[percentile(prices,.1), percentile(prices,.9)], wide:[percentile(prices,.05),percentile(prices,.95)]};
  });
  return {series, samples, count:samples.length, collapsed:samples.filter(sample => sample.collapsed).length};
}

export function systemStatus(state:Day) {
  if (state.collapsed) return 'collapse';
  return state.price < .985 || state.confidence < .5 ? 'warning' : 'healthy';
}
