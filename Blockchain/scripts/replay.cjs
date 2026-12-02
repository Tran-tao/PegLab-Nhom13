const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { ethers } = require('ethers');
const solc = require('solc');
const hre = require('hardhat');
const scale = 1e6;
const units = n => BigInt(Math.round(n * scale));

async function main() {
  const { DEFAULT_SEED, PRESETS, runStudy } = await import('./model.mjs');
  const params = { ...PRESETS[2].params, whale: Number(process.env.PEG_SHOCK ?? 35), seed: Number(process.env.PEG_SEED ?? DEFAULT_SEED) };
  assert.ok(Number.isInteger(params.whale) && params.whale >= 5 && params.whale <= 50, 'PEG_SHOCK: integer 5..50');
  assert.ok(Number.isInteger(params.seed) && params.seed >= 0 && params.seed <= 0xffffffff, 'PEG_SEED: integer 0..4294967295');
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
  let supply = units(params.supply);
  let volatileSupply = units(reference[0].volatileSupply);
  let reserve = units(reference[0].reserve);
  for(let i=1;i<=2;i++) {
    const prev=reference[i-1], next=reference[i];
    const buyback = units(next.buyback);
    const redeemed = units(next.redeemed);
    const pS = units(prev.price);
    const pV = units(prev.volatilePrice);
    const tx = await ledger.settle(i,buyback,redeemed,pS,pV);
    const receipt = await tx.wait();
    const event = receipt.logs.map(log=>ledger.interface.parseLog(log)).find(log=>log?.name==='Settled');
    // Match Solidity's integer divisions on the exact encoded transaction inputs.
    const mint = redeemed * 1000000n / pV;
    supply -= buyback + redeemed;
    volatileSupply += mint;
    reserve -= buyback * (pS < 150000n ? 150000n : pS) / 1000000n;
    const encodedExpected = {supply, volatileSupply, reserve, mint};
    const encodedActual = {supply:await ledger.supplyS(),volatileSupply:await ledger.supplyV(),
      reserve:await ledger.reserve(),mint:event.args.minted};
    assert.deepEqual(encodedActual, encodedExpected);
    const actual = Object.fromEntries(Object.entries(encodedActual).map(([k,v])=>[k,Number(v)/scale]));
    const expected = Object.fromEntries(Object.keys(actual).map(k=>[k,next[k]]));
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
  const file=path.join(folder,'receipt-'+params.whale+(params.seed===DEFAULT_SEED?'':'-seed-'+params.seed)+'.json');fs.writeFileSync(file,JSON.stringify(result,null,2));
  console.log('PASS: 8 exact fixed-point checks, 8 ABM tolerance checks, 3 negative controls. Saved',file);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
