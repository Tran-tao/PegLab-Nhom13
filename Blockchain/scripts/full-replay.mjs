import {writeFile} from 'node:fs/promises';
import {connect,deploy,replay,rowError,rowPass} from '../../src/ledger.ts';
import {PRESETS} from '../../src/model.ts';
const name=process.argv[2]??'collapse';
const preset=PRESETS.find(item=>item.id===name);
if(!preset)throw Error('Chọn một trong ba kịch bản: stable, stress, collapse');
const provider=await connect('http://127.0.0.1:8545');
try{
  const initial=await deploy(provider,{...preset.params,seed:42},[1]);
  const receipt=await replay(provider,initial,partial=>{
    const day=partial.days.length;
    if(day%10===0) console.log('Ngày',day,'/100');
  });
  const file=new URL('../results/full-'+name+'.json',import.meta.url);
  await writeFile(file,JSON.stringify(receipt,null,2)+'\n');
  const failures=receipt.days.filter(row=>!rowPass(row));
  console.log(`${receipt.days.length-failures.length}/${receipt.days.length} PASS · sai số lớn nhất ${Math.max(...receipt.days.map(rowError)).toExponential(4)}`);
  console.log(receipt.checks);
  if(failures.length||receipt.checks.some(check=>!check.pass))process.exitCode=1;
}finally{provider.destroy();}
