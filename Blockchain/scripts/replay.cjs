const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { ethers } = require('ethers');
const solc = require('solc');
const hre = require('hardhat');
const scale = 1e6;
const units = n => BigInt(Math.round(n * scale));

async function main() {
  const { PRESETS, runStudy } = await import('./model.mjs');
  const params = { ...PRESETS[2].params, whale: Number(process.env.PEG_SHOCK || 35) };
  assert.ok(Number.isInteger(params.whale) && params.whale >= 5 && params.whale <= 50, 'PEG_SHOCK: integer 5..50');
  const reference = runStudy(params, 2);
  const source = fs.readFileSync(path.join(__dirname,'../contracts/PegLedger.sol'),'utf8');
  const settings = { outputSelection: { '*': { '*': ['abi','evm.bytecode.object'] } } };
  const output = JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources:{'PegLedger.sol':{content:source}},settings})));
  const issues = (output.errors || []).filter(e => e.severity === 'error');
  assert.equal(issues.length,0,JSON.stringify(issues));
  const artifact = output.contracts['PegLedger.sol'].PegLedger;
  const provider = new ethers.BrowserProvider(hre.network.provider);
  const signer = await provider.getSigner(0);
  const ledger = await new ethers.ContractFactory(artifact.abi,artifact.evm.bytecode.object,signer)
    .deploy(units(params.supply),units(reference[0].reserve),params.cap);
  const deploy = await ledger.deploymentTransaction().wait();
  const result = { network:hre.network.name, chainId:Number((await provider.getNetwork()).chainId),
    address:await ledger.getAddress(), deployment:deploy.hash, params, days:[], checks:[] };
  for(let i=1;i<=2;i++) {
    const prev=reference[i-1], next=reference[i];
    const tx=await ledger.settle(i,units(next.buyback),units(next.burn-next.buyback),units(prev.price),units(prev.volatilePrice));
    const receipt=await tx.wait();
    const event=receipt.logs.map(log=>ledger.interface.parseLog(log)).find(log=>log.name==='Settled');
    const actual={supply:Number(await ledger.supplyS())/scale,volatileSupply:Number(await ledger.supplyV())/scale,
      reserve:Number(await ledger.reserve())/scale,mint:Number(event.args.minted)/scale};
    const expected=Object.fromEntries(Object.keys(actual).map(k=>[k,next[k]]));
    for(const k in actual) assert.ok(Math.abs(actual[k]-expected[k]) <= 0.000005, k+' differs from model');
    result.days.push({day:i,block:receipt.blockNumber,tx:receipt.hash,gas:receipt.gasUsed.toString(),actual,expected});
    console.log('Day',i,'block',receipt.blockNumber,'tx',receipt.hash,actual);
  }
  // Negative controls use eth_call on the deployed instance.
  const before=await ledger.day();
  for(const [name,attempt,reason] of [
    ['repeated day',()=>ledger.settle.staticCall(2,0,0,1000000,5500000),'day out of order'],
    ['over cap',()=>ledger.settle.staticCall(3,units(params.supply),0,1000000,5500000),'daily cap'],
    ['unauthorized caller',async()=>ledger.connect(await provider.getSigner(1)).settle.staticCall(3,0,0,1000000,5500000),'operator only']
  ]) {await assert.rejects(attempt,new RegExp(reason));result.checks.push({name,reason});}
  assert.equal(await ledger.day(),before);
  const folder=path.join(__dirname,'../results');fs.mkdirSync(folder,{recursive:true});
  const file=path.join(folder,'receipt-'+params.whale+'.json');fs.writeFileSync(file,JSON.stringify(result,null,2));
  console.log('PASS: 8 comparisons, 3 negative controls. Saved',file);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
