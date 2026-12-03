import {useEffect,useRef,type ReactNode} from 'react';
import * as echarts from 'echarts/core';
import {BarChart,HeatmapChart,LineChart} from 'echarts/charts';
import {AriaComponent,GridComponent,LegendScrollComponent,MarkLineComponent,TooltipComponent,VisualMapComponent} from 'echarts/components';
import {CanvasRenderer} from 'echarts/renderers';
import type {EChartsType} from 'echarts/core';
import type {EChartsOption} from 'echarts';
import {Download,Info} from 'lucide-react';

echarts.use([BarChart,HeatmapChart,LineChart,AriaComponent,GridComponent,LegendScrollComponent,MarkLineComponent,TooltipComponent,VisualMapComponent,CanvasRenderer]);

export const num=(n:number,d=2)=>Number.isFinite(n)?n.toLocaleString('vi-VN',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';
export const pct=(n:number,d=1)=>num(n*100,d)+'%';
export const money=(n:number,d=3)=>num(n,d)+' USD';
export const COLORS={sim:'#31cfba',original:'#849aff',other:'#f0ac58',real:'#d995f5',danger:'#e77788',blue:'#6d9cff'};
export function Help({text}:{text:string}){return <span className="help" tabIndex={0} aria-label={text}><Info size={14}/><span role="tooltip">{text}</span></span>}
export function download(name:string,content:BlobPart,type:string){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a'); a.href=url;a.download=name;a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function csv(rows:Record<string,unknown>[]){
  const keys=Object.keys(rows[0]??{});
  return '\uFEFF'+[keys.join(','),...rows.map(row=>keys.map(key=>{
    const value=String(row[key]??'');
    return /[",\r\n]/.test(value)?'"'+value.replace(/"/g,'""')+'"':value;
  }).join(','))].join('\n');
}
export function Panel({title,subtitle,children,action,className=''}:{title:string;subtitle?:string;children:ReactNode;action?:ReactNode;className?:string}){
  return <section className={'panel '+className}><header className="panel-head"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</header>{children}</section>;
}
export function Badge({children,actual=false}:{children:ReactNode;actual?:boolean}){
  return <span className={'source '+(actual?'actual':'synthetic')}><i/>{children}</span>;
}
export function Stat({label,value,description,tone='mint'}:{label:string;value:ReactNode;description:string;tone?:string}){
  return <div className="stat" data-tone={tone}><div>{label} <Help text={description}/></div><strong>{value}</strong></div>;
}
export function Chart({label,option,light=false,height=320,png=false}:{label:string;option:EChartsOption;light?:boolean;height?:number;png?:boolean}){
  const node=useRef<HTMLDivElement>(null), inst=useRef<EChartsType|null>(null);
  useEffect(()=>{
    const el=node.current;
    if(!el)return;
    const chart=echarts.init(el,undefined,{renderer:'canvas'});
    inst.current=chart;
    const observer=new ResizeObserver(()=>chart.resize());
    observer.observe(el);
    return ()=>{observer.disconnect();chart.dispose();inst.current=null;};
  },[]);
  useEffect(()=>{
    const foreground=light?'#425569':'#a6b8cc', grid=light?'#e2e8ef':'#273547';
    inst.current?.setOption({
      aria:{enabled:true,description:label},animationDuration:220,textStyle:{fontFamily:'Inter,Segoe UI,sans-serif',color:foreground},
      ...option,
      legend:{textStyle:{color:foreground},inactiveColor:grid,type:'scroll',top:4,...option.legend},
      tooltip:{backgroundColor:light?'#fff':'#142131',borderColor:grid,textStyle:{color:light?'#12283c':'#e7eff8'},confine:true,...option.tooltip},
    },{notMerge:true});
  },[option,light,label]);
  return <><div ref={node} className="chart" style={{height}} role="img" aria-label={label}/>{png&&<div className="export-row"><button type="button" className="btn ghost" onClick={()=>{
    const url=inst.current?.getDataURL({type:'png',pixelRatio:2,backgroundColor:light?'#fff':'#111a28'});
    if(!url)return;
    const a=document.createElement('a');a.href=url;a.download='PegLab.png';a.click();
  }}><Download size={15}/> PNG</button></div>}</>;
}
export function axes(x:string[]|number[],light:boolean,name?:string){
  const color=light?'#63748b':'#9ab0c5';
  return {grid:{top:46,bottom:38,left:60,right:22},xAxis:{type:'category' as const,data:x,axisLabel:{color,hideOverlap:true},axisLine:{lineStyle:{color:light?'#c3d0df':'#334459'}}},
    yAxis:{type:'value' as const,name,axisLabel:{color},splitLine:{lineStyle:{color:light?'#e2e8ef':'#26374b'}}}};
}
