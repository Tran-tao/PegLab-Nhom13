import React from "react";
import {
  Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

const cyan = '#22d3ee';
const purple = '#ad97fa';
const amber = '#f6af55';
const text = '#91a0b6';
const tooltipStyle = { background: '#161e2c', border: '1px solid #344155', borderRadius: 9, color: '#f1f5f9' };
const usd = value => '$' + Number(value).toFixed(3);
const xtick = { fill: text, fontSize: 11 };
const ytick = { fill: text, fontSize: 10 };
const commonAxis = { axisLine: false, tickLine: false, tickMargin: 10 };
const byDay = (data, end) => {
  const known = new Map(data.map(point => [point.day, point]));
  return Array.from({ length: end + 1 }, (_, day) => known.get(day) ?? { day });
};

export function PriceChart({ history, status }) {
  const lastDay = history.at(-1).day;
  const end = Math.min(100, Math.max(30, Math.ceil((lastDay + 2) / 10) * 10));
  const data = byDay(history, end);
  const color = status === 'collapse' ? '#ef596f' : cyan;
  const lowest = Math.min(...history.map(point => point.price));
  const minPrice = lowest < .6 ? 0 : Math.max(0, Math.floor((lowest - .025) * 10) / 10);
  const maxVolatile = Math.max(1, ...history.map(point => point.volatilePrice));
  return <div className="chart price-chart" role="img" aria-label="Giá stablecoin và token hấp thụ theo ngày, hai trục USD">
    <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
      <ComposedChart data={data} margin={{ top: 10, right: 4, left: 1, bottom: 6 }}>
        <defs><linearGradient id="peg-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={.25} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient></defs>
        <CartesianGrid stroke="#263141" strokeDasharray="3 5" vertical={false} />
        <XAxis {...commonAxis} dataKey="day" type="number" domain={[0,end]} tick={xtick} tickCount={7} tickFormatter={n => 'N' + n} />
        <YAxis {...commonAxis} yAxisId="stable" domain={[minPrice, 1.05]} ticks={minPrice === 0 ? [0,.25,.5,.75,1] : undefined} tick={ytick} width={45} tickFormatter={n => '$'+n.toFixed(2)} />
        <YAxis {...commonAxis} yAxisId="volatile" orientation="right" domain={[0,Math.ceil(maxVolatile*1.12)]} tick={ytick} width={40} tickFormatter={n => '$'+n} />
        <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: '#b3c5d8' }} formatter={usd} labelFormatter={n => 'Ngày '+n} />
        <ReferenceLine yAxisId="stable" y={1} stroke="#8f9eb0" strokeOpacity={.75} strokeDasharray="5 5" />
        <Area yAxisId="stable" dataKey="price" name="Stablecoin" type="linear" stroke={color} strokeWidth={2.5} fill="url(#peg-area)" dot={data.length < 3 ? true : false} activeDot={{r:4}} isAnimationActive={false} />
        <Line yAxisId="volatile" dataKey="volatilePrice" name="Token hấp thụ" type="linear" stroke={purple} strokeWidth={1.9} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  </div>;
}

export function FlowChart({ history }) {
  const latest = history.at(-1).day;
  const start = Math.max(1, latest - 19);
  const data = byDay(history, Math.max(start+11,latest)).filter(d => d.day >= start);
  const flows = [
    { key: 'burn', title: 'S đã đốt', unit: 'triệu S', color: cyan },
    { key: 'mint', title: 'V mới đúc', unit: 'triệu V', color: amber },
  ];
  return flows.map(({ key, title, unit, color }) => <section key={key}>
    <h3 style={{fontSize: 13, color}}>{title} ({unit})</h3>
    <div className="chart flow-chart" role="img" aria-label={title + ' theo ngày, ' + unit}>
      <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
        <BarChart data={data} margin={{ top: 5, right: 8, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#263141" strokeDasharray="3 5" vertical={false} />
          <XAxis {...commonAxis} dataKey="day" tick={xtick} minTickGap={10} tickFormatter={n => 'N'+n} />
          <YAxis {...commonAxis} tick={ytick} width={37} />
          <Tooltip contentStyle={tooltipStyle} formatter={n => [Number(n).toFixed(3)+' '+unit,title]} labelFormatter={n => 'Ngày '+n} />
          <Bar dataKey={key} fill={color} maxBarSize={15} radius={[3,3,0,0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  </section>);
}
