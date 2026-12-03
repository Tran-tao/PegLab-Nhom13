import {DEFAULT_RULES,DEFAULT_SEED,MAX_DAYS,PRESETS,runStudy,sampleStudy,summarizeSamples,type Params,type Rules} from './model.ts';

export interface Sweep {params:Params;shocks:number[];n:number;start:number;rules:Rules}
export interface MonteRequest extends Sweep {kind:'monte';pair:[number,number]}
export interface GridRequest extends Sweep {kind:'grid';axis:'reserve'|'whale';single:boolean}
export interface MarketPoint {day:number;price:number|null}
export interface FitRequest {kind:'fit';points:MarketPoint[];split:number;shockDay:number}
export type Job=MonteRequest|GridRequest|FitRequest;
const seeds = (start:number,n:number)=>Array.from({length:n},(_,i)=>(start+i)>>>0);
export const gridAxes = {
  reserve:{x:[0,5,10,20,40,80],y:[.5,.7,1,1.3,1.6,1.9],xLabel:'Dự trữ (%)',yLabel:'Độ nhạy α'},
  whale:{x:[10,20,25,35,40,50],y:[5,10,20,25,50,100],xLabel:'Sốc bán ω (%)',yLabel:'Trần đốt κ (%)'},
};

export function wilson(k:number,n:number){
  const z=1.95996398454,p=k/n,den=1+z*z/n;
  const middle=(p+z*z/(2*n))/den;
  const half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
  return [k===0?0:Math.max(0,middle-half),k===n?1:Math.min(1,middle+half)] as const;
}

export function monte(job:MonteRequest,progress:(done:number,total:number)=>void){
  const all=seeds(job.start,job.n).map((seed,i)=>{
    const row=sampleStudy(job.params,job.shocks,seed,job.rules);
    if((i+1)%10===0||i+1===job.n)progress(i+1,job.n);
    return row;
  });
  const summary=summarizeSamples(all);
  const counts=Array<number>(MAX_DAYS+1).fill(0);
  for(const sample of all)if(sample.collapseDay!==null)counts[sample.collapseDay]++;
  return {series:summary.series,collapsed:summary.collapsed,count:job.n,ci:wilson(summary.collapsed,job.n),counts,
    pair:job.pair.map(seed=>all.find(v=>v.seed===seed)??sampleStudy(job.params,job.shocks,seed,job.rules))};
}

export function sensitivity(job:GridRequest,progress:(done:number,total:number)=>void){
  const {x,y}=gridAxes[job.axis], sampleSeeds=job.single?[DEFAULT_SEED]:seeds(job.start,job.n), total=x.length*y.length*sampleSeeds.length;
  let done=0;
  return y.flatMap((yy,j)=>x.map((xx,i)=>{
    const params=job.axis==='reserve'?{...job.params,reserve:xx,panic:yy}:{...job.params,whale:xx,cap:yy};
    let deaths=0,sumFloor=0,recovered=0, day:null|number=null,final=0;
    for(const seed of sampleSeeds){
      const row=sampleStudy(params,job.shocks,seed,job.rules);
      deaths+=Number(row.collapsed);sumFloor+=Math.min(...row.prices);recovered+=Number(row.recoveryDay!==null);
      day=row.collapseDay;final=row.prices.at(-1)!;
      done++;
    }
    progress(done,total);
    return {i,j,xx,yy,n:sampleSeeds.length,deaths,meanFloor:sumFloor/sampleSeeds.length,recovered,day,
      label:day!==null?String(day):final>=job.rules.recovery?'H':'G'};
  }));
}
export interface Score {rmse:number;mae:number;n:number;baselineRmse:number}
function score(path:number[],points:MarketPoint[]):Score{
  const errors=points.filter(p=>p.price!==null).map(p=>({error:path[p.day]-p.price!,baseline:1-p.price!}));
  if(!errors.length)throw Error('Cửa sổ đánh giá thiếu điểm quan sát hợp lệ.');
  const n=errors.length;
  return {n,mae:errors.reduce((s,p)=>s+Math.abs(p.error),0)/n,
    rmse:Math.sqrt(errors.reduce((s,p)=>s+p.error**2,0)/n),
    baselineRmse:Math.sqrt(errors.reduce((s,p)=>s+p.baseline**2,0)/n)};
}
export function fit(job:FitRequest,progress:(done:number,total:number)=>void){
  const train=job.points.filter(p=>p.day<job.split),test=job.points.filter(p=>p.day>=job.split);
  const original={...PRESETS[2].params,seed:DEFAULT_SEED};
  const days=Math.max(...job.points.map(p=>p.day));
  const path=(p:Params)=>runStudy(p,days,[job.shockDay],DEFAULT_RULES).map(x=>x.price);
  const source=path(original);
  const options=[0,5,10,20,40].flatMap(reserve=>[.4,.6,.9,1.3,1.9].flatMap(panic=>
    [10,20,25,35,40].map(whale=>({...original,reserve,panic,whale}))));
  let winner=original,best=score(source,train),curve=source;
  options.forEach((candidate,i)=>{
    const data=path(candidate),result=score(data,train);
    if(result.rmse<best.rmse){best=result;winner=candidate;curve=data;}
    if((i+1)%5===0)progress(i+1,options.length);
  });
  return {original,winner,source,curve,train:best,test:score(curve,test),originalTest:score(source,test),total:options.length};
}
export type MonteResult=ReturnType<typeof monte>;
export type GridResult=ReturnType<typeof sensitivity>;
export type FitResult=ReturnType<typeof fit>;
export type JobResult=MonteResult|GridResult|FitResult;
export type JobMessage={type:'progress';done:number;total:number}|{type:'result';value:JobResult}|{type:'error';reason:string};
