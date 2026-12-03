import {useEffect,useMemo,useState} from 'react';
import {Download,Pause,Play,RotateCcw,SkipBack,SkipForward,Zap} from 'lucide-react';
import {DEFAULT_SEED,PARAMETERS,PRESETS,runStudy,systemStatus,type Params} from './model.ts';
import {axes,Badge,Chart,COLORS,csv,download,Help,money,num,Panel,pct,Stat} from './ui.tsx';
export interface Shared {params:Params;shocks:number[]}
export interface SharedProps {scenario:Shared;setScenario:(scenario:Shared)=>void;light:boolean}
const groups = {
  'Giá S và V': [{field:'price',name:'Giá S (USD)',color:COLORS.sim},{field:'volatilePrice',name:'Giá V (USD)',color:COLORS.original}],
  'Niềm tin và hành vi': [{field:'confidence',name:'Niềm tin',color:COLORS.sim},{field:'pool',name:'Độ sâu pool',color:COLORS.original},{field:'retail',name:'Retail bán',color:COLORS.other},{field:'liquidity',name:'LP rút',color:COLORS.danger}],
  'Dòng token và quỹ': [{field:'burn',name:'Đốt S (triệu S)',color:COLORS.sim},{field:'mint',name:'Đúc V (triệu V)',color:COLORS.original},{field:'reserve',name:'Dự trữ (triệu USD)',color:COLORS.other}],
} as const;
type Group=keyof typeof groups;
const statusLabels={healthy:'Ổn định',warning:'Cảnh báo',collapse:'Sụp đổ'};

export function Simulation({scenario,setScenario,light}:SharedProps){
  const {params,shocks}=scenario;
  const [day,setDay]=useState(16),[playing,setPlaying]=useState(false),[shockDay,setShockDay]=useState(1),[group,setGroup]=useState<Group>('Giá S và V');
  const path=useMemo(()=>runStudy(params,100,shocks),[params,shocks]);
  const current=path[day],prev=path[Math.max(0,day-1)], status=systemStatus(current);
  const first=shocks[0]??Infinity;
  const recovery=path.find(row=>row.day>=first&&row.price>=.99)?.day;
  useEffect(()=>{
    if(!playing||day>=100)return;
    const timer=window.setTimeout(()=>setDay(day+1),160);
    return ()=>window.clearTimeout(timer);
  },[playing,day]);
  const scale=group==='Niềm tin và hành vi'?100:1;
  const series=groups[group].map((s,i)=>({type:'line' as const,name:s.name,symbol:'none',yAxisIndex:group==='Giá S và V'?i:0,
    lineStyle:{color:s.color,width:2.3},itemStyle:{color:s.color},
    data:path.map(row=>Number((row[s.field]*scale).toFixed(6))),
    ...(i===0?{markLine:{silent:true,symbol:'none',label:{show:false},lineStyle:{type:'dashed' as const,color:'#7692b0'},data:[{xAxis:day},...(group==='Giá S và V'?[{yAxis:1}]:[])]}}:{})}));
  const chartAxes=axes(path.map(row=>row.day),light,scale===100?'%':undefined);
  return <div className="sim-grid">
    <Panel title="Thiết lập kịch bản" subtitle="Thông số đầu vào và lịch cú sốc" className="sim-settings">
      <div className="presets">{PRESETS.map(p=><button className="btn" key={p.id} onClick={()=>{
        setScenario({params:{...p.params,seed:DEFAULT_SEED},shocks:[1]});setDay(0);setPlaying(false);
      }}>{p.name}</button>)}</div>
      {PARAMETERS.map(s=><label className="slider" key={s.key}><span>{s.label} <small>{s.symbol}</small></span><output>{num(params[s.key],s.step<1?1:0)} {s.unit}</output>
        <input type="range" min={s.min} max={s.max} step={s.step} value={params[s.key]} onChange={e=>setScenario({...scenario,params:{...params,[s.key]:Number(e.target.value)}})}/></label>)}
      <label className="field">Seed <Help text="Cùng seed, tham số và lịch sốc cho cùng một quỹ đạo."/><input type="number" min={0} max={4294967295} value={params.seed??DEFAULT_SEED} onChange={e=>setScenario({...scenario,params:{...params,seed:Math.max(0,Math.min(4294967295,Math.trunc(Number(e.target.value))))}})}/></label>
      <form className="field" onSubmit={e=>{e.preventDefault();if(shockDay>=1&&shockDay<=100)setScenario({...scenario,shocks:[...new Set([...shocks,shockDay])].sort((a,b)=>a-b)});}}>
        <label htmlFor="shockday">Thêm cú sốc</label><div className="inline"><input id="shockday" type="number" min={1} max={100} value={shockDay} onChange={e=>setShockDay(Number(e.target.value))}/><button className="btn" type="submit"><Zap size={15}/> Thêm</button></div>
      </form>
      <div className="chips">{shocks.map(s=><button className="btn ghost" key={s} aria-label={'Xóa cú sốc ngày '+s} onClick={()=>setScenario({...scenario,shocks:shocks.filter(n=>s!==n)})}>Ngày {s} ×</button>)}{!shocks.length&&<small>Chưa đặt cú sốc.</small>}</div>
    </Panel>
    <div className="stack min-w-0">
      <div className="stat-grid">
        <Stat label="Giá stablecoin" description="Giá của S trong mô hình, tham chiếu mức neo 1 USD." value={money(current.price)} tone={status==='collapse'?'red':'mint'}/>
        <Stat label="Niềm tin" description="Chỉ số niềm tin tổng hợp, thang 0–100%." value={pct(current.confidence)} tone="purple"/>
        <Stat label="Quỹ dự trữ" description="Tiền quỹ còn tại cuối ngày, tính theo triệu USD." value={num(current.reserve)+' triệu'} tone="gold"/>
      </div>
      <Panel title="Diễn biến sau cú sốc" subtitle="Kéo thanh thời gian để xem trạng thái từng ngày." action={<Badge>Mô phỏng · PegLab</Badge>}>
        <div className="toolbar"><button className="btn primary" onClick={()=>{if(day===100)setDay(0);setPlaying(day===100||!playing);}}>{playing&&day<100?<Pause size={16}/>:<Play size={16}/>} {playing&&day<100?'Tạm dừng':'Phát'}</button>
          <button className="btn icon" aria-label="Lùi một ngày" onClick={()=>{setPlaying(false);setDay(Math.max(0,day-1));}}><SkipBack size={17}/></button>
          <button className="btn icon" aria-label="Tiến một ngày" onClick={()=>{setPlaying(false);setDay(Math.min(100,day+1));}}><SkipForward size={17}/></button>
          <button className="btn icon" aria-label="Đặt lại ngày 0" onClick={()=>{setPlaying(false);setDay(0);}}><RotateCcw size={16}/></button>
          <strong>Ngày {day}/100</strong><span className={'state is-'+status}>{statusLabels[status]}</span>
          <button className="btn ghost" onClick={()=>download('PegLab-mo-phong.csv',csv(path.map(({agents,...row})=>{void agents;return row;})),'text/csv;charset=utf-8')}><Download size={15}/> CSV</button>
        </div>
        <input className="time" type="range" min={0} max={100} value={day} aria-label="Ngày mô phỏng" onChange={e=>{setPlaying(false);setDay(Number(e.target.value));}}/>
        <div className="tabs">{(Object.keys(groups) as Group[]).map(g=><button className="btn ghost" key={g} aria-pressed={g===group} onClick={()=>setGroup(g)}>{g}</button>)}</div>
        {group==='Dòng token và quỹ'?<div className="flow-grid">{series.map((flow,i)=>{
          const unit=['triệu S','triệu V','triệu USD'][i];
          return <div key={flow.name}><h3>{flow.name}</h3><Chart label={flow.name+' · Mô phỏng PegLab'} height={235} light={light} png option={{
            ...axes(path.map(row=>row.day),light,unit),legend:{show:false},tooltip:{trigger:'axis'},series:[flow],
          }}/></div>;
        })}</div>:<Chart label={group+' trong mô phỏng PegLab'} light={light} png option={{...chartAxes,
          ...(group==='Giá S và V'?{grid:{...chartAxes.grid,right:56},yAxis:[{...chartAxes.yAxis,max:1.05,name:'S · USD'}, {...chartAxes.yAxis,name:'V · USD',splitLine:{show:false}}]}:{}),
          legend:{top:4},tooltip:{trigger:'axis'},series}}/>}
      </Panel>
      <Panel title={'Chuyện gì xảy ra ở ngày '+day} subtitle={recovery===undefined?'Chưa chạm lại ngưỡng 0,99 USD sau sốc trong 100 ngày.':`Kịch bản chạm ngưỡng 0,99 USD ở ngày ${recovery}.`}>
        {day===0?<p>Trạng thái ban đầu. Giá S ở mức neo và niềm tin bằng 100%.</p>:<div className="story">
          <p>Cá voi bán <b>{num(current.whale)} triệu S</b>. Retail đang bán chiếm <b>{pct(current.retail)}</b>, còn LP rút vốn chiếm <b>{pct(current.liquidity)}</b>.</p>
          <p>Quỹ mua <b>{num(current.buyback)} triệu S</b> và chi <b>{num(prev.reserve-current.reserve)} triệu USD</b>. Nhánh quy đổi đốt <b>{num(current.redeemed)} triệu S</b> và đúc <b>{num(current.mint)} triệu V</b>.</p>
          <p>Còn <b>{num(current.unabsorbed)} triệu S</b> bán chưa hấp thụ. Độ sâu pool ở <b>{pct(current.pool)}</b>. {current.collapsed&&!prev.collapsed?'Ba điều kiện sụp đổ đồng thời được thỏa mãn.':''}</p>
        </div>}
      </Panel>
    </div>
  </div>;
}
