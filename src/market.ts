export type Point={t:number;p:number};
export interface Provenance {provider:string;retrieved:string;url:string;sha256?:string}
export interface Snapshot extends Provenance {series:Record<string,Point[]>}
export interface Quote {id:string;symbol:string;price:number|null;circulating:number|null}
export interface Tape extends Provenance {assets:Quote[]}
export const HISTORY_START='2022-05-01', USDC_START='2023-03-09';
export const ASSETS=['tether','usd-coin','dai','ethena-usde','first-digital-usd'];
const DAY=86400;
export const dateUTC=(seconds:number)=>new Date(seconds*1000).toISOString().slice(0,10);
export function align(start:string,days:number,observations:Point[]){
  const first=Date.parse(start+'T00:00:00Z')/1000;
  return Array.from({length:days},(_,day)=>{
    const timestamp=first+day*DAY;
    const nearest=observations.filter(v=>v.p>0&&Math.abs(v.t-timestamp)<=3*3600)
      .reduce<Point|null>((best,v)=>!best||Math.abs(v.t-timestamp)<Math.abs(best.t-timestamp)?v:best,null);
    return {day,date:dateUTC(timestamp),price:nearest?.p??null};
  });
}
export function parseHistoryCSV(text:string):Snapshot {
  const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  if(lines[0].trim().toLowerCase()!=='date,asset,price')throw Error('CSV cần dòng đầu date,asset,price.');
  const observed:Record<string,Map<number,number>>={UST:new Map(),LUNA:new Map(),USDC:new Map()};
  for(const [i,line] of lines.slice(1).entries()){
    if(!line.trim())continue;
    const [date,asset,value,...extra]=line.trim().split(',').map(s=>s.trim());
    const map=Object.hasOwn(observed,asset)?observed[asset]:null;
    const price=Number(value), t=Date.parse(date+'T00:00:00Z')/1000;
    if(!map || extra.length || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(t) || dateUTC(t)!==date || !Number.isFinite(price) || price<=0){
      throw Error('CSV không hợp lệ tại dòng '+(i+2)+'.');
    }
    if(map.has(t))throw Error('Mỗi tài sản chỉ có một giá mỗi ngày. Kiểm tra dòng '+(i+2)+'.');
    map.set(t,price);
  }
  const series=Object.fromEntries(Object.entries(observed).filter(([,m])=>m.size).map(([k,m])=>[k,[...m.entries()].sort(([a],[b])=>a-b).map(([t,p])=>({t,p}))]));
  if(!Object.keys(series).length)throw Error('CSV không có dữ liệu giá.');
  return {provider:'CSV người dùng cung cấp',retrieved:new Date().toISOString(),url:'',series};
}
export async function request<T>(url:string, signal?:AbortSignal):Promise<T>{
  const timeout=AbortSignal.timeout(9000);
  const response=await fetch(url,{signal:signal?AbortSignal.any([signal,timeout]):timeout});
  if(!response.ok)throw Error(`HTTP ${response.status}`);
  if(!response.headers.get('content-type')?.includes('json'))throw Error('Máy chủ không trả JSON.');
  return await response.json() as T;
}
export function local<T>(name:string,signal?:AbortSignal){
  return request<T>(import.meta.env.BASE_URL+'data/'+name+'.json',signal);
}
async function viaProxy<T>(relative:string,external:string,signal?:AbortSignal){
  try{return await request<T>(relative,signal);}catch(err){if(signal?.aborted)throw err;return request<T>(external,signal);}
}
export async function freshTape(signal:AbortSignal):Promise<Tape>{
  const url='https://stablecoins.llama.fi/stablecoins?includePrices=true';
  const {peggedAssets}=await viaProxy<{peggedAssets:{gecko_id:string;symbol:string;price:number|null;circulating?:{peggedUSD?:number}}[]}>('/api/stables',url,signal);
  const assets=ASSETS.map(id=>peggedAssets.find(x=>x.gecko_id===id)).flatMap(x=>x?[{id:x.gecko_id,symbol:x.symbol,
    price:Number.isFinite(x.price)&&Number(x.price)>0?x.price:null,circulating:x.circulating?.peggedUSD??null}]:[]);
  if(!assets.length||!assets.some(x=>x.price!==null))throw Error('API thiếu giá theo danh sách theo dõi.');
  return {provider:'DefiLlama Stablecoins',url,retrieved:new Date().toISOString(),assets};
}
export async function freshHistory(signal:AbortSignal):Promise<Snapshot>{
  const query='chart/'+ASSETS.map(id=>'coingecko:'+id).join(',')+'?end='+Math.floor(Date.now()/1000)+'&span=30&period=1d';
  const url='https://coins.llama.fi/'+query;
  const {coins}=await viaProxy<{coins:Record<string,{prices:{timestamp:number;price:number}[]}>}>('/api/coins/'+query,url,signal);
  const series=Object.fromEntries(ASSETS.map(id=>[id,(coins['coingecko:'+id]?.prices??[])
    .filter(x=>Number.isFinite(x.timestamp)&&Number.isFinite(x.price)&&x.price>0).map(x=>({t:x.timestamp,p:x.price}))]));
  if(!Object.values(series).some(v=>v.length))throw Error('API thiếu lịch sử giá.');
  return {provider:'DefiLlama Coins',url,retrieved:new Date().toISOString(),series};
}
export function loadCache<T extends Provenance>(key:string):T|null{
  try{
    const read=localStorage.getItem('peglab-data-'+key);
    if(!read)return null;
    const result=JSON.parse(read) as T;
    return Number.isFinite(Date.parse(result.retrieved))?result:null;
  }catch{return null;}
}
export function saveCache(key:string,value:Provenance){
  try{localStorage.setItem('peglab-data-'+key,JSON.stringify(value));}catch{/* optional persistence */}
}
