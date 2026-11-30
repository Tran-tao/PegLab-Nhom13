import React, { useEffect, useReducer, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowDownRight, ArrowLeftRight, ArrowRight, BarChart3, BookOpen,
  ChevronDown, CircleDollarSign, Download, Gauge, Layers3, Pause, Play,
  RotateCcw, Shield, SkipForward, Users, Wallet, X, Zap,
} from 'lucide-react';
import { advance, initialState, MAX_DAYS, PARAMETERS, PRESETS, runStudy, systemStatus } from './model.js';
import { FlowChart, PriceChart } from './charts.jsx';
import './styles.css';

const labels = { healthy: 'HEALTHY', warning: 'DE-PEGGING WARNING', collapse: 'DEATH SPIRAL COLLAPSE' };
const explanations = {
  healthy: 'Giá trong vùng ổn định và niềm tin đạt ngưỡng.',
  warning: 'Giá thấp hơn $0.985 hoặc niềm tin dưới 50%.',
  collapse: 'Quỹ đã cạn, giá dưới $0.66 và niềm tin dưới 18% khi chế độ sụp đổ kích hoạt.',
};
const locale = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const usd = value => '$' + value.toFixed(3);
const millions = value => '$' + locale.format(value) + 'M';
const pct = value => locale.format(value * 100) + '%';
const initialPreset = PRESETS[1];
function replay(params, currentDay, shockDays) {
  const path = [initialState(params)];
  const shocks = new Set(shockDays);
  for (let day = 1; day <= currentDay; day++) path.push(advance(path.at(-1), params, shocks.has(day)));
  return path;
}

function init() {
  return { params: { ...initialPreset.params }, mode: initialPreset.id, history: runStudy(initialPreset.params, 16), shockDays: [1], playing: false };
}

function reducer(state, action) {
  const day = state.history.at(-1).day;
  switch (action.type) {
    case 'preset':
      return { params: { ...action.preset.params }, mode: action.preset.id,
        history: [initialState(action.preset.params)], shockDays: [1], playing: false };
    case 'reset':
      return { ...state, history: [initialState(state.params)], shockDays: [], playing: false };
    case 'parameter': {
      const params = { ...state.params, [action.key]: action.value };
      return { ...state, params, mode: 'custom', history: replay(params, day, state.shockDays) };
    }
    case 'toggle':
      return day < MAX_DAYS ? { ...state, playing: !state.playing } : state;
    case 'tick':
    case 'step':
    case 'shock': {
      if (day >= MAX_DAYS || (action.type === 'tick' && !state.playing)) return state;
      const shockDays = action.type === 'shock' && !state.shockDays.includes(day + 1)
        ? [...state.shockDays, day + 1] : state.shockDays;
      const next = advance(state.history.at(-1), state.params, shockDays.includes(day + 1));
      return { ...state, shockDays, history: [...state.history, next],
        playing: action.type === 'tick' && next.day < MAX_DAYS };
    }
    default: return state;
  }
}

function exportHistory(history, params) {
  const fields = Object.keys(history[0]);
  const settings = Object.keys(params);
  const lines = [[...fields, ...settings.map(key => 'param_' + key)].join(','),
    ...history.map(point => [...fields.map(key => point[key]), ...settings.map(key => params[key])].join(','))];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'peglab-day-' + history.at(-1).day + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Parameters({ state, dispatch }) {
  return <aside className="panel parameters" aria-labelledby="parameters-title">
    <div className="panel-heading"><div className="section-icon"><Layers3 size={17} /></div>
      <div><h2 id="parameters-title">Tham số mô phỏng</h2><p>Điều kiện ban đầu và hành vi</p></div>
    </div>
    <div className="sliders">
      {PARAMETERS.map(field => {
        const value = state.params[field.key];
        const fill = 100 * (value - field.min) / (field.max - field.min);
        return <div className="slider" key={field.key}>
          <div className="flex justify-between items-center gap-2">
            <label htmlFor={field.key}>{field.label} <span className="symbol">{field.symbol}</span></label>
            <output htmlFor={field.key}>{locale.format(value)}{field.unit === '%' ? '%' : field.unit ? ' ' + field.unit : ''}</output>
          </div>
          <input type="range" id={field.key} min={field.min} max={field.max} step={field.step}
            value={value} style={{ '--fill': fill + '%' }} aria-valuetext={value + ' ' + field.unit}
            onChange={event => dispatch({ type: 'parameter', key: field.key, value: Number(event.target.value) })} />
          <div className="flex justify-between endpoints"><span>{field.min}</span><span>{field.max}</span></div>
        </div>;
      })}
    </div>
    <div className="model-note"><Activity size={15} /><span>Đổi tham số sẽ tính lại từ ngày 0, giữ lịch cú sốc và ngày đang xem.</span></div>
  </aside>;
}

function Kpi({ label, Icon, value, description, tone }) {
  return <article className="panel kpi" data-tone={tone}>
    <div className="flex items-center justify-between gap-2"><h2>{label}</h2><span className="kpi-icon"><Icon size={16} /></span></div>
    <div className="kpi-value">{value}</div><p>{description}</p>
  </article>;
}

function AgentBreakdown({ last }) {
  const agents = [
    { label: 'Kinh doanh chênh lệch', type: 'Arbitrageurs', key: 'arbitrage', Icon: ArrowLeftRight, color: '#22d3ee' },
    { label: 'Nhà đầu tư nhỏ lẻ', type: 'Retail Holders', key: 'retail', Icon: Users, color: '#f6af55' },
    { label: 'Nhà cung cấp thanh khoản', type: 'Liquidity Providers', key: 'liquidity', Icon: Layers3, color: '#ad97fa' },
  ];
  return <article className="panel agents">
    <div className="section-head"><div><h2>Hành vi tác nhân</h2><p>Tỷ lệ hành động trong từng nhóm</p></div><Users size={18} /></div>
    {agents.map(({ label, type, key, Icon, color }) => <div className="agent-row" key={key} style={{ '--agent': color }}>
      <div className="agent-icon"><Icon size={15} /></div><div className="min-w-0 grow"><div className="flex justify-between items-center gap-2">
        <b>{label}</b><strong>{pct(last[key])}</strong></div><small>{type}</small>
        <div className="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(last[key]*100)}>
          <i style={{width: last[key] * 100 + '%'}} />
        </div>
      </div>
    </div>)}
    <div className="pool"><span>Độ sâu thanh khoản còn lại</span><strong>{pct(last.pool)}</strong></div>
  </article>;
}

function FormulaDialog({ dialogRef }) {
  return <dialog ref={dialogRef} aria-labelledby="math-title" onClick={event => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  }}>
    <div className="dialog-body">
      <div className="flex justify-between items-start gap-4"><div><p className="eyebrow">PHỤ LỤC PHƯƠNG PHÁP</p><h2 id="math-title">Mô hình toán học</h2></div>
        <form method="dialog"><button className="icon-button" aria-label="Đóng"><X size={19} /></button></form>
      </div>
      <p>Mô hình sai phân với bước 1 ngày. S là cung stablecoin, N là cung token hấp thụ, K là vốn hóa token hấp thụ, R là dự trữ USD và D là độ sâu thị trường chuẩn hóa. S, N, K và R dùng đơn vị triệu. Giá tính bằng USD trên mỗi token.</p>
      <h3>1. Niềm tin và hành vi rút khỏi thị trường</h3>
      <pre>gₜ = max(0, 1 − Pₛ,ₜ)   ·   fₜ = 1 − Cₜ   ·   hₜ = max(0, 1 − 2Cₜ){'\n'}rₜ = clip(0.30gₜ + 0.60αhₜ){'\n'}ℓₜ = clip(0.45gₜ + 0.15fₜ + 0.53αhₜ){'\n'}Dₜ₊₁ = clip(Dₜ + 0.09(1−Dₜ)Cₜ − 0.26ℓₜ, 0.07, 1){'\n'}Xₜ = min(Sₜ, ωSₜ·𝟙 cú sốc + 0.23Sₜrₜ)</pre>
      <p>Khi C xuống dưới 50%, h tăng. Khách lẻ bán thêm và nhà cung cấp thanh khoản rút khỏi pool. Tỷ lệ kinh doanh chênh lệch là σ(28(g−0.025)) × C¹·³⁵ × clip(1.3Pᵥ/Pᵥ,₀) khi g &gt; 0.002 và hệ thống còn hoạt động. Hàm σ là logistic.</p>
      <h3>2. Mua lại bằng dự trữ, sau đó đốt và đúc</h3>
      <pre>qₜ = max(0.15, Pₛ,ₜ)   ·   Lₜ = κSₜ{ '\n' }Bₜ = min(Xₜ, Lₜ, Rₜ/qₜ, Sₜ(0.055 + 0.18gₜ)){ '\n' }Aₜ = min(Xₜ − Bₜ + 0.20Sₜgₜ, Lₜ − Bₜ, 0.08Sₜaₜ, 0.10KₜCₜ){ '\n' }Sₜ₊₁ = Sₜ − Bₜ − Aₜ   ·   Rₜ₊₁ = Rₜ − Bₜqₜ{ '\n' }Nₜ₊₁ = Nₜ + Aₜ / Pᵥ,ₜ</pre>
      <p>B là số stablecoin mua lại và đốt bằng quỹ dự trữ. A là số stablecoin mua và đốt qua arbitrage. Khi độ lệch chưa đủ 0.2%, A bằng 0. Mỗi đơn vị stablecoin đốt qua arbitrage nhận token V trị giá 1 USD theo giá V đầu bước. Hai cơ chế chia sẻ cùng một trần đốt.</p>
      <h3>3. Tác động giá và điều kiện sụp đổ</h3>
      <pre>Uₜ = max(0, Xₜ − Bₜ − Aₜ){ '\n' }Pₛ,ₜ₊₁ = clip(Pₛ,ₜ + 0.19gₜCₜDₜ₊₁ + 0.38·max(0,Bₜ+Aₜ−Xₜ)/Sₜ{ '\n' }                 − 0.62 Uₜ/(SₜDₜ₊₁) − 0.18Pₛ,ₜ·𝟙 sụp đổ){ '\n' }Kₜ₊₁ = Kₜ exp(−1.45Aₜ/Kₜ − 0.10fₜ·clip(10gₜ) − 0.09ℓₜ − 0.22·𝟙 sụp đổ){ '\n' }Pᵥ,ₜ₊₁ = Kₜ₊₁/Nₜ₊₁   ·   dₜ = clip(1 − Pᵥ,ₜ₊₁/Pᵥ,ₜ){ '\n' }Cₜ₊₁ = clip([Cₜ + 0.055(1−Cₜ)Pₛ,ₜ₊₁] · exp(−α[1.05(1−Pₛ,ₜ₊₁) + 0.85dₜ]))</pre>
      <p>Chế độ sụp đổ kích hoạt khi R cạn, Pₛ &lt; 0.66 và C &lt; 0.18. Từ bước kế tiếp, arbitrage và mua lại dừng, C bằng 0. Chế độ này là trạng thái hấp thụ trong mô hình. Hệ số là giả định để khảo sát, kịch bản Terra/LUNA lấy cảm hứng từ lịch sử và dùng dữ liệu tổng hợp.</p>
      <a href="https://libertystreeteconomics.newyorkfed.org/2023/07/runs-on-stablecoins/" target="_blank" rel="noreferrer">Bối cảnh lịch sử · Federal Reserve Bank of New York ↗</a>
    </div>
  </dialog>;
}

function App() {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const math = useRef(null);
  const { params, history, mode, playing } = state;
  const last = history.at(-1);
  const status = systemStatus(last);
  const reachedEnd = last.day >= MAX_DAYS;
  const deviation = (1 - last.price) * 100;
  const pastShock = [...history].reverse().find(row => row.whale > 0);
  const modeName = PRESETS.find(item => item.id === mode)?.name ?? 'Tùy chỉnh';
  const pending = state.shockDays.some(day => day > last.day);
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => dispatch({ type: 'tick' }), 320);
    return () => clearInterval(timer);
  }, [playing]);

  return <>
    <header className="topbar"><div className="shell top-inner flex justify-between items-center gap-3">
      <div className="identity flex items-center gap-3"><div className="logo"><Activity size={21} /></div>
        <div><strong>Peg<span>Lab</span></strong><small>STABLECOIN RESEARCH TERMINAL</small></div>
      </div>
      <div className="flex items-center gap-2 top-actions"><span className="sandbox-tag"><i /> Mô phỏng</span>
        <button className="secondary math-top" onClick={() => math.current.showModal()}><BookOpen size={15} /> <span>Mô hình toán học</span></button>
      </div>
    </div></header>
    <main className="shell">
      <section className="intro">
        <div className="intro-title">
          <div><p className="eyebrow">PHÒNG NGHIÊN CỨU RỦI RO DEFI</p>
            <h1>Mất neo giá &amp; rút tiền hàng loạt</h1>
            <p className="intro-description">Mô phỏng stablecoin thuật toán dưới cú sốc thanh khoản.</p></div>
          <div className="current-status" data-status={status} title={explanations[status]} role="status">
            <span>TRẠNG THÁI HỆ THỐNG</span><strong><i />{labels[status]}</strong>
          </div>
        </div>
        <div className="toolbar flex flex-wrap gap-2 items-center">
          <button className="primary" disabled={reachedEnd} onClick={() => dispatch({ type: 'toggle' })}>
            {playing ? <Pause size={16} /> : <Play size={16} />}{playing ? 'Tạm dừng' : 'Chạy mô phỏng'}
          </button>
          <button className="secondary" disabled={reachedEnd} onClick={() => dispatch({ type: 'step' })}><SkipForward size={16} /> Bước +1 ngày</button>
          <button className="secondary" onClick={() => dispatch({ type: 'reset' })}><RotateCcw size={15} /> Đặt lại</button>
          <button className="shock-button" disabled={reachedEnd} onClick={() => dispatch({ type: 'shock' })}><Zap size={16} /> Kích hoạt cú sốc cá voi</button>
          <div className="day-readout"><span>TIẾN ĐỘ</span><strong>{String(last.day).padStart(2,'0')} <em>/ 100 ngày</em></strong></div>
        </div>
      </section>
      <section className="preset-area" aria-label="Kịch bản cài sẵn">
        <div className="preset-label"><span>KỊCH BẢN</span><small>{modeName}</small></div>
        {PRESETS.map((preset, index) => {
          const Icon = [Shield, BarChart3, ArrowDownRight][index];
          return <button key={preset.id} className="preset" data-preset={preset.id} aria-pressed={mode === preset.id}
            onClick={() => dispatch({ type: 'preset', preset })}>
            <span className="preset-icon"><Icon size={17} /></span><span><strong>{preset.name}</strong><small>{preset.subtitle}</small></span>
            <ArrowRight className="preset-arrow" size={14} />
          </button>;
        })}
      </section>

      <div className="dashboard-grid">
        <Parameters state={state} dispatch={dispatch} />
        <div className="analytics min-w-0">
          <div className="kpi-grid">
            <Kpi label="Giá stablecoin" Icon={CircleDollarSign} value={usd(last.price)}
              description={deviation > .0001 ? 'Lệch neo ↓ ' + locale.format(deviation) + '%' : 'Neo tham chiếu $1.000'} tone={status === 'healthy' ? 'cyan' : status === 'warning' ? 'amber' : 'red'} />
            <Kpi label="Giá token hấp thụ" Icon={Layers3} value={usd(last.volatilePrice)}
              description={'Vốn hóa hiện tại ' + millions(last.capital)} tone="purple" />
            <Kpi label="Quỹ dự trữ" Icon={Wallet} value={millions(last.reserve)}
              description={pct(last.reserve / params.supply) + ' cung stablecoin ban đầu'} tone="cyan" />
            <Kpi label="Niềm tin thị trường" Icon={Gauge} value={pct(last.confidence)}
              description={'Ngưỡng lan truyền 50%'} tone={last.confidence < .5 ? 'red' : 'cyan'} />
          </div>
          <article className="panel price-panel">
            <div className="section-head"><div><h2>Diễn biến giá</h2><p>Trái · Stablecoin (USD)　/　Phải · Token hấp thụ (USD)</p></div>
              <button className="secondary export" onClick={() => exportHistory(history, params)}><Download size={15} /> CSV</button>
            </div>
            <div className="legend"><span><i className={status === 'collapse' ? 'red' : 'cyan'} /> Stablecoin</span>
              <span><i className="purple" /> Token hấp thụ</span><span><i className="dashed" /> Neo $1.00</span></div>
            <PriceChart history={history} status={status} />
            <div className="timeline-note"><Zap size={14} /><span>{pending ? 'Cú sốc đã lên lịch ngày 1. Bấm Chạy mô phỏng hoặc Bước +1 ngày.' :
              pastShock ? 'Cú sốc gần nhất: ngày ' + pastShock.day + ' · Bán ' + locale.format(pastShock.whale) + 'M stablecoin.' :
              'Chưa có cú sốc. Dùng nút kích hoạt để bán theo tỷ lệ cá voi.'}</span></div>
          </article>
          <div className="lower-grid">
            <article className="panel flows"><div className="section-head"><div><h2>Đúc và đốt theo ngày</h2><p>Hai biểu đồ dùng chung các ngày quan sát</p></div><BarChart3 size={18} /></div>
              <FlowChart history={history} />
              <p className="chart-note">Đọc mỗi chuỗi theo đơn vị và thang dọc ghi trên biểu đồ.</p>
            </article>
            <AgentBreakdown last={last} />
          </div>
        </div>
      </div>
      <footer className="flex flex-wrap justify-between items-center gap-3">
        <span>PegLab · Dữ liệu tổng hợp · Bước thời gian 1 ngày</span>
        <button className="text-button" onClick={() => math.current.showModal()}><BookOpen size={15} /> Xem mô hình toán học <ChevronDown size={14} /></button>
      </footer>
    </main>
    <FormulaDialog dialogRef={math} />
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
