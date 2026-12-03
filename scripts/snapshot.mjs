import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {writeFile} from 'node:fs/promises';

const base='https://coins.llama.fi/chart/';
const assets=['tether','usd-coin','dai','ethena-usde','first-digital-usd'];
const ids=assets.map(id=>'coingecko:'+id);
const start=(date)=>Date.parse(date+'T00:00:00Z')/1000;
const spot='https://stablecoins.llama.fi/stablecoins?includePrices=true';
const usdc=base+'coingecko:usd-coin?start='+start('2023-03-09')+'&span=8&period=1d';
const recent=base+ids.join(',')+'?end='+Math.floor(Date.now()/1000)+'&span=30&period=1d';
const terra = base+'coingecko:terrausd,coingecko:terra-luna?start='+start('2022-05-01')+'&span=21&period=1d';
const fetchJson=async url=>{
  const curl=process.platform==='win32'?'curl.exe':'curl';
  const {stdout:raw}=await promisify(execFile)(curl,['--fail','--silent','--show-error','--max-time','24',url],{maxBuffer:4*1024*1024});
  return {data:JSON.parse(raw),source:{url,retrieved:new Date().toISOString(),sha256:createHash('sha256').update(raw).digest('hex')}};
};
function rows(data,id){
  return (data.coins[id]?.prices??[]).map(({timestamp,price})=>({t:timestamp,p:price})).filter(x=>x.p>0);
}
const [tf,sf,lf,hf]=await Promise.allSettled([fetchJson(terra),fetchJson(usdc),fetchJson(spot),fetchJson(recent)]);
const save=(name,value)=>writeFile(new URL('../public/data/'+name,import.meta.url),JSON.stringify(value,null,2)+'\n');
await Promise.all([
  tf.status==='fulfilled'&&save('terra.json',{provider:'DefiLlama Coins',...tf.value.source,
    series:{UST:rows(tf.value.data,'coingecko:terrausd'),LUNA:rows(tf.value.data,'coingecko:terra-luna')}}),
  sf.status==='fulfilled'&&save('usdc.json',{provider:'DefiLlama Coins',...sf.value.source,series:{USDC:rows(sf.value.data,'coingecko:usd-coin')}}),
  lf.status==='fulfilled'&&save('stablecoins.json',{provider:'DefiLlama Stablecoins',...lf.value.source,
    assets:assets.map(id=>lf.value.data.peggedAssets.find(x=>x.gecko_id===id)).filter(Boolean).map(x=>({id:x.gecko_id,symbol:x.symbol,price:x.price,
      circulating:x.circulating?.peggedUSD}))}),
  hf.status==='fulfilled'&&save('stable-history.json',{provider:'DefiLlama Coins',...hf.value.source,series:Object.fromEntries(ids.map((id,i)=>[assets[i],rows(hf.value.data,id)]))}),
]);
for(const [label,value] of [['Terra',tf],['USDC',sf],['Giá và cung',lf],['Lịch sử 30 ngày',hf]]) {
  console.log(label,value.status,value.status==='rejected'?String(value.reason):value.value.source.retrieved);
  if(value.status==='rejected')process.exitCode=1;
}
