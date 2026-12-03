import {useEffect,useRef,useState} from 'react';
import {Download,Play,Square} from 'lucide-react';
import {DEFAULT_RULES,PRESETS,type Rules} from './model.ts';
import {gridAxes,type GridRequest,type GridResult,type MonteResult} from './jobs.ts';
import type {SharedProps} from './simulation.tsx';
import {useWorker} from './useWorker.ts';
import {axes,Badge,Chart,COLORS,csv,download,Help,money,num,Panel,pct,Stat} from './ui.tsx';

export function Progress({progress,cancel,error}:{progress:{done:number;total:number}|null;cancel:()=>void;error:string}){
  return <>{error&&<p className="error" role="alert">{error}</p>}{progress&&<div className="stack"><div role="status">Đã xử lý {progress.done}/{progress.total}</div><progress value={progress.done} max={progress.total} aria-label="Tiến độ mô phỏng"/><button className="btn" onClick={cancel}><Square size={14}/> Dừng tính</button></div>}</>;
}
const baseline={...PRESETS[2].params,panic:.6,seed:42};
export function MonteCarlo({scenario,light}:SharedProps){
  const worker=useWorker<MonteResult>(),[n,N]=useState(20),[source,S]=useState('report'),[start,Start]=useState(42),[seedA,SA]=useState(42),[seedB,SB]=useState(48),[wide,W]=useState(false);
  const invoked=useRef(false);
  const [runLabel,L]=useState('');
  function run(){
    const params=source==='report'?baseline:scenario.params,shocks=source==='report'?[1]:scenario.shocks;
    L(`Sốc ${params.whale}% · dự trữ ${params.reserve}% · α ${params.panic} · ngày sốc ${shocks.join(', ')||'—'} · seed đầu ${start}`);
    worker.run({kind:'monte',params,shocks,n,start,pair:[seedA,seedB],rules:DEFAULT_RULES});
  }
  useEffect(()=>{if(!invoked.current){invoked.current=true;run();}}); // First visit presents the report configuration.
  const data=worker.result;
  return <div className="stack"><Panel title="Thiết lập lô chạy" action={<Badge>Mô phỏng · PegLab</Badge>}>
    <div className="form-grid">
      <label className="field">Kịch bản<select value={source} onChange={e=>S(e.target.value)}><option value="report">Mẫu báo cáo · α 0,6</option><option value="sim">Từ trang Mô phỏng</option></select></label>
      <label className="field">Số seed<select value={n} onChange={e=>N(Number(e.target.value))}>{[20,100,500,1000].map(v=><option key={v}>{v}</option>)}</select></label>
      <label className="field">Seed đầu<input type="number" min={0} max={4294967295} value={start} onChange={e=>Start(Number(e.target.value)>>>0)}/></label>
      <label className="field">Seed A<input type="number" min={0} max={4294967295} value={seedA} onChange={e=>SA(Number(e.target.value)>>>0)}/></label>
      <label className="field">Seed B<input type="number" min={0} max={4294967295} value={seedB} onChange={e=>SB(Number(e.target.value)>>>0)}/></label>
    </div>
    <button className="btn primary" disabled={!!worker.progress} onClick={run}><Play size={15}/> Chạy Monte Carlo</button>
    <Progress {...worker}/>
  </Panel>{data&&<>
    <div className="stat-grid"><Stat label="Lượt sụp đổ" description="Số seed thỏa đồng thời ba điều kiện sụp đổ trong 100 ngày." value={data.collapsed+'/'+data.count}/><Stat label="Tỷ lệ mô phỏng" description="Số lượt sụp đổ chia số seed đã chạy." value={pct(data.collapsed/data.count)} tone="red"/>
      <Stat label="Wilson 95%" description="Khoảng Wilson hai phía dùng xấp xỉ nhị thức cho tỷ lệ trong mô hình." value={pct(data.ci[0])+' – '+pct(data.ci[1])}/></div>
    <Panel title="Dải giá theo ngày và hai seed" subtitle={runLabel} action={<Badge>Mô phỏng · PegLab</Badge>}>
      <div className="tabs"><button className="btn ghost" aria-pressed={!wide} onClick={()=>W(false)}>Dải 10–90%</button><button className="btn ghost" aria-pressed={wide} onClick={()=>W(true)}>Dải 5–95%</button>
        <button className="btn ghost" onClick={()=>download('PegLab-Monte-Carlo.csv',csv(data.series.map(r=>({day:r.day,mean:r.mean,p10:r.band[0],p90:r.band[1],p05:r.wide[0],p95:r.wide[1]}))),'text/csv')}><Download size={15}/> CSV</button></div>
      <Chart label="Dải phân vị giá mô phỏng và đường giá của hai seed" light={light} png option={{...axes(data.series.map(r=>r.day),light,'USD'),tooltip:{trigger:'axis'},series:[
        {type:'line',name:'Biên dưới',data:data.series.map(r=>(wide?r.wide:r.band)[0]),stack:'band',symbol:'none',lineStyle:{opacity:0},silent:true},
        {type:'line',name:wide?'Dải 5–95%':'Dải 10–90%',data:data.series.map(r=>{const b=wide?r.wide:r.band;return b[1]-b[0];}),stack:'band',symbol:'none',lineStyle:{opacity:0},areaStyle:{color:COLORS.sim,opacity:.17},silent:true},
        {type:'line',name:'Trung bình',data:data.series.map(r=>r.mean),symbol:'none',itemStyle:{color:COLORS.sim},lineStyle:{width:3}},
        ...data.pair.map((row,i)=>({type:'line' as const,name:`Seed ${row.seed} · ${i?'B':'A'}`,data:row.prices,symbol:'none',itemStyle:{color:i?COLORS.original:COLORS.other},lineStyle:{width:2}})),
      ]}}/>
      <div className="story">{data.pair.map((r,i)=><p key={i}><b>Seed {r.seed}</b> · {r.collapseDay===null?'chưa sụp đổ':`sụp đổ ngày ${r.collapseDay}`} · đáy {money(Math.min(...r.prices))} · ngày 100 {money(r.prices.at(-1)!)}</p>)}</div>
    </Panel>
    <Panel title="Phân bố ngày sụp đổ" action={<Badge>Mô phỏng · PegLab</Badge>} subtitle={`${data.count-data.collapsed} lượt chưa sụp đổ đến ngày 100.`}>
      <Chart label="Số lượt sụp đổ theo ngày" light={light} height={230} option={{...axes(data.counts.map((_,i)=>i),light,'lượt'),tooltip:{trigger:'axis'},series:[{type:'bar',name:'Lượt sụp đổ',data:data.counts,itemStyle:{color:COLORS.danger}}]}}/>
    </Panel></>}</div>;
}

const rulesFields=[{key:'recovery',label:'Giá phục hồi (USD)',step:.001,max:1},{key:'reserve',label:'Dự trữ dưới (triệu USD)',step:1e-7,max:1000},{key:'confidence',label:'Niềm tin dưới (0–1)',step:.01,max:1},{key:'price',label:'Giá S dưới (USD)',step:.01,max:1}] as const;
export function Sensitivity({scenario,light}:SharedProps){
  const worker=useWorker<GridResult>(),[axis,A]=useState<GridRequest['axis']>('reserve'),[n,N]=useState(20),[single,S]=useState(true),[source,C]=useState('report'),[rules,R]=useState<Rules>(DEFAULT_RULES);
  const [last,store]=useState({axis,single,source,description:''});
  const active=gridAxes[last.axis], data=worker.result, maxDay=100;
  function run(){
    const params=source==='report'?{...PRESETS[2].params,panic:.6}:scenario.params,shocks=source==='report'?[1]:scenario.shocks;
    const description=`S₀ ${params.supply} · M₀ ${params.capital} · sốc ngày ${shocks.join(', ')||'—'} · seed ${single?42:params.seed??42}`;
    store({axis,single,source,description});
    worker.run({kind:'grid',params,shocks,n,start:params.seed??42,rules,axis,single});
  }
  const boot=useRef(false);
  useEffect(()=>{if(!boot.current){boot.current=true;run();}});
  return <div className="stack"><Panel title="Cấu hình phép quét" subtitle="Mỗi ô giữ các tham số ngoài hai trục theo kịch bản đã chọn." action={<Badge>Mô phỏng · PegLab</Badge>}>
    <div className="form-grid"><label className="field">Hai trục<select value={axis} onChange={e=>A(e.target.value as GridRequest['axis'])}><option value="reserve">Dự trữ × α</option><option value="whale">Sốc bán ω × trần đốt κ</option></select></label>
      <label className="field">Kịch bản nền<select value={source} onChange={e=>C(e.target.value)}><option value="report">Thông số Bảng 8</option><option value="sim">Từ trang Mô phỏng</option></select></label>
      <label className="field">Số seed mỗi ô<select value={single?0:n} onChange={e=>{const v=Number(e.target.value);S(v===0);if(v)N(v);}}><option value={0}>Seed 42 đơn</option>{[20,50,100,500,1000].map(v=><option key={v}>{v}</option>)}</select></label></div>
    <details><summary>Ngưỡng phục hồi và điều kiện sụp đổ</summary><div className="form-grid">{rulesFields.map(item=><label className="field" key={item.key}>{item.label}
      <input type="number" min={0} max={item.max} step={item.step} value={rules[item.key]} onChange={e=>R({...rules,[item.key]:Math.max(0,Math.min(item.max,Number(e.target.value)))})}/></label>)}</div>
      <button className="btn ghost" onClick={()=>R(DEFAULT_RULES)}>Khôi phục ngưỡng báo cáo</button></details>
    <div className="toolbar"><button className="btn primary" disabled={!!worker.progress} onClick={run}><Play size={15}/> Chạy heatmap</button><Help text="Cờ sụp đổ bật nếu cả ba đại lượng cùng thấp hơn ngưỡng. Cờ đã bật được giữ đến cuối mô phỏng."/></div>
    <Progress {...worker}/>
  </Panel>
  {data&&<Panel title={last.single?'Kết cục từng ô · seed 42':'Tỷ lệ sụp đổ theo tham số'} subtitle={last.description} action={<Badge>Mô phỏng · PegLab</Badge>}>
    <Chart label={`Heatmap ${active.xLabel} theo ${active.yLabel}`} light={light} height={365} png option={{
      grid:{top:36,bottom:70,left:58,right:35},
      xAxis:{type:'category',name:active.xLabel,nameLocation:'middle',nameGap:27,data:active.x.map(String)},
      yAxis:{type:'category',name:active.yLabel,data:active.y.map(String)},
      tooltip:{formatter:(params)=>{const d=Array.isArray(params)?params[0]:params;const row=data[d.dataIndex];return `${active.xLabel}: ${row.xx}<br>${active.yLabel}: ${row.yy}<br>Sụp đổ ${row.deaths}/${row.n}<br>Đáy giá ${num(row.meanFloor,4)} USD`;}},
      visualMap:{min:0,max:last.single?maxDay:100,show:!last.single,orient:'horizontal',left:'center',bottom:0,inRange:{color:['#2e8a82','#e9b267','#b04465']}},
      series:[{type:'heatmap',data:data.map(r=>({value:[r.i,r.j,last.single?(r.day===null?(r.label==='H'?0:44):100-r.day):100*r.deaths/r.n],
        label:{formatter:last.single?r.label:pct(r.deaths/r.n,0)}})),label:{show:true,color:'#081a23',fontWeight:'bold'}}],
    }}/>
    <p>{last.single?'Số nguyên là ngày sụp đổ. H là giá cuối kỳ đạt ngưỡng phục hồi. G là giá cuối kỳ dưới ngưỡng dù chưa sụp đổ.':'Mỗi ô báo tỷ lệ trong tập seed. Số lần phục hồi và đáy giá trung bình có trong bảng chi tiết.'}</p>
    <details><summary>Bảng chi tiết có thể đọc bằng bàn phím</summary><div className="scroll"><table><thead><tr><th>{active.xLabel}</th><th>{active.yLabel}</th><th>Kết cục</th><th>Đáy giá</th><th>Chạm ngưỡng phục hồi</th></tr></thead>
      <tbody>{data.map(v=><tr key={v.i+':'+v.j}><td>{v.xx}</td><td>{v.yy}</td><td>{last.single?v.label:`${v.deaths}/${v.n}`}</td><td>{num(v.meanFloor,4)}</td><td>{v.recovered}/{v.n}</td></tr>)}</tbody></table></div></details>
    <button className="btn ghost" onClick={()=>download('PegLab-do-nhay.csv',csv(data),'text/csv')}><Download size={15}/> CSV</button>
  </Panel>}</div>;
}
