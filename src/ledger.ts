import {Contract,ContractFactory,JsonRpcProvider,formatUnits,parseUnits,type ContractRunner} from 'ethers';
import artifact from './peg-artifact.json' with {type:'json'};
import {runStudy,type Day,type Params} from './model.ts';

const SCALE=12, UNIT=10n**12n;
const QUOTE_FLOOR=15n*UNIT/100n, REDEEM_LIMIT=998n*UNIT/1000n;
const zero=0n;
const min=(a:bigint,b:bigint)=>a<b?a:b;
const max=(a:bigint,b:bigint)=>a>b?a:b;
export const TOLERANCE=.000005;
export const FIELDS=['supply','volatileSupply','reserve','mint'] as const;
type Values=Record<typeof FIELDS[number],number>;
export interface ReceiptRow {day:number;block:number;tx:string;gas:string;actual:Values;expected:Values;event?:string;encodingMatch?:boolean}
export interface Negative {name:string;reason:string;pass?:boolean}
export interface LedgerReceipt {chainId:number;address:string;deployment:string;params?:Params;shocks?:number[];
  network?:string;precision?:number;days:ReceiptRow[];checks:Negative[]}

export const pack=(value:number)=>parseUnits(value.toFixed(SCALE),SCALE);
const real=(value:bigint)=>Number(formatUnits(value,SCALE));
export function rowError(row:ReceiptRow){return Math.max(...FIELDS.map(k=>Math.abs(row.actual[k]-row.expected[k])));}
export const rowPass=(row:ReceiptRow)=>rowError(row)<=TOLERANCE&&row.encodingMatch!==false;

export interface Settlement {supply:bigint;volatileSupply:bigint;reserve:bigint}
export function funding(p:Day):Settlement{return {supply:pack(p.supply),volatileSupply:pack(p.volatileSupply),reserve:pack(p.reserve)};}
export function encodeSettlement(before:Settlement,prev:Day,next:Day,capPct:number){
  const cap=before.supply*BigInt(capPct)/100n;
  const pS=pack(prev.price), pV=pack(Math.max(1e-9,prev.volatilePrice)), quote=max(QUOTE_FLOOR,pS);
  // Keep integer calldata inside the same economic caps. Rounding may move a
  // limit by a fraction of a micro-unit compared with the off-chain state.
  const b=min(pack(next.buyback),min(cap,before.reserve*UNIT/quote));
  const a=min(pack(next.redeemed),max(zero,cap-b));
  const effectiveS=a>zero?min(pS,REDEEM_LIMIT-1n):pS;
  const spent=b*max(QUOTE_FLOOR,effectiveS)/UNIT;
  const minted=a*UNIT/pV;
  return {args:[next.day,b,a,effectiveS,pV] as const,
    expected:{supply:before.supply-b-a,volatileSupply:before.volatileSupply+minted,reserve:before.reserve-spent}, minted};
}

function metadata(p:Params,shocks:number[],address:string,deployment:string):LedgerReceipt {
  return {chainId:31337,network:'Hardhat',address,deployment,precision:SCALE,params:p,shocks,days:[],checks:[]};
}
export async function connect(url:string){
  const provider=new JsonRpcProvider(url,undefined,{cacheTimeout:-1,pollingInterval:120});
  try {
    const chain=await provider.send('eth_chainId',[]);
    if(BigInt(chain)!==31337n)throw Error('Chỉ nhận Hardhat cục bộ chain ID 31337.');
    const client=await provider.send('web3_clientVersion',[]);
    if(typeof client!=='string'||!/hardhat|edr/i.test(client))throw Error('RPC không nhận diện được Hardhat.');
    return provider;
  } catch(e){provider.destroy();throw e;}
}
export async function deploy(provider:JsonRpcProvider,params:Params,shocks:number[]){
  const signer=await provider.getSigner(0), beginning=runStudy(params,0,shocks)[0], start=funding(beginning);
  const contract=await new ContractFactory(artifact.abi,artifact.bytecode,signer).deploy(start.supply,start.reserve,params.cap);
  const tx=contract.deploymentTransaction();
  if(!tx||!await tx.wait(1,30000))throw Error('Không nhận được biên nhận triển khai.');
  return metadata(params,shocks,await contract.getAddress(),tx.hash);
}
function instance(address:string, runner:ContractRunner){return new Contract(address,artifact.abi,runner);}
export async function replay(provider:JsonRpcProvider, initial:LedgerReceipt, onRow:(receipt:LedgerReceipt)=>void){
  if(!initial.params||!initial.shocks)throw Error('Hãy triển khai hợp đồng cho kịch bản trước khi phát lại.');
  const params=initial.params, path=runStudy(params,100,initial.shocks);
  const contract=instance(initial.address,await provider.getSigner(0));
  const currentDay=Number(await contract.day());
  if(currentDay!==initial.days.length)throw Error('Trạng thái hợp đồng khác biên nhận. Hãy triển khai lại.');
  let state:Settlement={supply:await contract.supplyS(),volatileSupply:await contract.supplyV(),reserve:await contract.reserve()};
  const rows=[...initial.days], next={...initial,days:rows};
  for(let i=currentDay+1;i<=100;i++){
    const previous=path[i-1], expectedDay=path[i], data=encodeSettlement(state,previous,expectedDay,params.cap);
    const tx=await contract.settle(...data.args);
    const receipt=await tx.wait(1,30000);
    if(!receipt)throw Error('Quá thời gian đợi biên nhận ngày '+i);
    const settled=receipt.logs.map((log:{topics:readonly string[];data:string})=>contract.interface.parseLog(log)).find((log:{name:string}|null)=>log?.name==='Settled');
    if(!settled)throw Error('Biên nhận thiếu sự kiện Settled, ngày '+i);
    state={supply:await contract.supplyS(),volatileSupply:await contract.supplyV(),reserve:await contract.reserve()};
    const encoded=state.supply===data.expected.supply&&state.volatileSupply===data.expected.volatileSupply&&state.reserve===data.expected.reserve&&
      settled.args.minted===data.minted&&settled.args.reserveAfter===state.reserve&&Number(settled.args.day)===i&&
      settled.args.buyback===data.args[1]&&settled.args.redemption===data.args[2];
    rows.push({day:i,block:receipt.blockNumber,tx:receipt.hash,gas:receipt.gasUsed.toString(),event:'Settled',encodingMatch:encoded,
      actual:{supply:real(state.supply),volatileSupply:real(state.volatileSupply),reserve:real(state.reserve),mint:real(settled.args.minted)},
      expected:{supply:expectedDay.supply,volatileSupply:expectedDay.volatileSupply,reserve:expectedDay.reserve,mint:expectedDay.mint}});
    onRow({...next,days:[...rows]});
  }
  return {...next,checks:await negative(provider,initial.address,state.supply)};
}
async function negative(provider:JsonRpcProvider,address:string,supply:bigint){
  const contract=instance(address,await provider.getSigner(0));
  const outsider=instance(address,await provider.getSigner(1));
  const day=await contract.day();
  const cases=[
    {name:'Ghi trùng ngày',reason:'day out of order',action:()=>contract.settle.staticCall(day,0n,0n,UNIT,UNIT)},
    {name:'Vượt trần đốt',reason:'daily cap',action:()=>contract.settle.staticCall(day+1n,supply+1n,0n,UNIT,UNIT)},
    {name:'Sai người vận hành',reason:'operator only',action:()=>outsider.settle.staticCall(day+1n,0n,0n,UNIT,UNIT)},
  ];
  const results:Negative[]=[];
  for(const item of cases){
    let pass=false;
    try{await item.action();}catch(err){pass=String(err).includes(item.reason);}
    results.push({name:item.name,reason:item.reason,pass});
  }
  return results;
}

const isValues=(value:unknown):value is Values=>{
  if(!value||typeof value!=='object')return false;
  return FIELDS.every(k=>typeof (value as Values)[k]==='number'&&Number.isFinite((value as Values)[k])&&(value as Values)[k]>=0);
};
export function parseReceipt(value:unknown):LedgerReceipt {
  if(!value||typeof value!=='object')throw Error('Biên nhận phải là object JSON.');
  const r=value as LedgerReceipt;
  if(r.chainId!==31337||!/^0x[0-9a-fA-F]{40}$/.test(r.address)||!/^0x[0-9a-fA-F]{64}$/.test(r.deployment)||
     !Array.isArray(r.days)||r.days.length>100||!Array.isArray(r.checks)||
     !r.days.every((d,i)=>d&&d.day===i+1&&Number.isInteger(d.block)&&d.block>0&&/^0x[0-9a-fA-F]{64}$/.test(d.tx)&&
       typeof d.gas==='string'&&/^\d+$/.test(d.gas)&&isValues(d.actual)&&isValues(d.expected))||
     !r.checks.every(c=>c&&typeof c.name==='string'&&typeof c.reason==='string'&&(c.pass===undefined||typeof c.pass==='boolean'))){
    throw Error('Biên nhận thiếu trường, sai thứ tự ngày hoặc không thuộc Hardhat 31337.');
  }
  return r;
}
