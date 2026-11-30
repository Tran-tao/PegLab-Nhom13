export const MAX_DAYS = 100;
export const PARAMETERS = [
  { key: 'supply', label: 'Cung stablecoin ban đầu', symbol: 'S₀', min: 100, max: 1000, step: 10, unit: 'M USD' },
  { key: 'capital', label: 'Vốn hóa token hấp thụ', symbol: 'V₀', min: 200, max: 2000, step: 10, unit: 'M USD' },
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

const clip = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const sigmoid = value => 1 / (1 + Math.exp(-value));

// Continuum of heterogeneous agents. The sigmoid is the fraction whose
// private activation threshold is crossed, so reruns are deterministic.
export function initialState(params) {
  return {
    day: 0, price: 1, volatilePrice: params.capital / 100, capital: params.capital,
    supply: params.supply, volatileSupply: 100, reserve: params.supply * params.reserve / 100,
    confidence: 1, pool: 1, tokenLoss: 0, collapsed: false,
    retail: 0, arbitrage: 0, liquidity: 0, whale: 0, sales: 0,
    buyback: 0, burn: 0, mint: 0, unabsorbed: 0,
  };
}

export function advance(prev, params, triggerWhale = false) {
  if (prev.day >= MAX_DAYS) return prev;
  const day = prev.day + 1;
  const gap = Math.max(0, 1 - prev.price);
  const panic = params.panic;
  const failure = 1 - prev.confidence;
  const contagion = prev.confidence < 0.5 ? (0.5 - prev.confidence) * 2 : 0;
  const wave = triggerWhale ? params.whale / 100 * prev.supply : 0;

  // The three intensities are within-cohort participation rates, not shares
  // of a single population. LPs reduce market depth but do not directly sell S.
  const retail = clip(gap * .30 + contagion * .60 * panic);
  const liquidity = clip(gap * .45 + failure * .15 + contagion * .53 * panic);
  const arbitrage = prev.collapsed || gap <= .002 ? 0 : clip(
    sigmoid((gap - .025) * 28) * (prev.confidence ** 1.35) * clip(prev.volatilePrice / (params.capital / 100) * 1.3)
  );
  const pool = clip(prev.pool + .09 * (1 - prev.pool) * prev.confidence - .26 * liquidity, .07, 1);
  const ordinarySales = prev.supply * retail * .23;
  const sales = Math.min(prev.supply, wave + ordinarySales);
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
  const redeemed = gap > .002 && !prev.collapsed ? Math.max(0, Math.min(
    offer, cap - buyback, prev.supply * .08 * arbitrage,
    prev.capital * .10 * prev.confidence
  )) : 0;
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
  const collapsed = prev.collapsed || (reserve < 1e-7 && confidence < .18 && price < .66);
  return { day, price, volatilePrice, capital, supply, volatileSupply, reserve,
    confidence, pool, tokenLoss, collapsed, retail, arbitrage, liquidity,
    whale: wave, sales, buyback, burn: burned, mint, unabsorbed };
}

export function runStudy(params, days = MAX_DAYS) {
  const path = [initialState(params)];
  for (let day = 1; day <= days; day++) path.push(advance(path.at(-1), params, day === 1));
  return path;
}

export function systemStatus(state) {
  if (state.collapsed) return 'collapse';
  return state.price < .985 || state.confidence < .5 ? 'warning' : 'healthy';
}
