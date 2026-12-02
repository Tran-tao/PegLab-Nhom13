const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');

async function main(){
 const {DEFAULT_SEED,PRESETS,runStudy}=await import('./model.mjs');
 const baselineMint=runStudy({...PRESETS[2].params,seed:DEFAULT_SEED},2)[2].mint;
 const ui=readline.createInterface({input:process.stdin,output:process.stdout});
 let who, shock, guess, note;
 try{
  who=(await ui.question('Tên người trực tiếp kiểm tra: ')).trim();
  const raw=(await ui.question('Cú sốc bạn chọn (số nguyên 5–50, khác 35): ')).trim();
  shock=Number(raw);
  guess=(await ui.question('Trước khi chạy: dự đoán lượng V đúc ngày 2 so với mốc sốc 35% và giải thích: ')).trim();
  if(!who || !raw || !guess || !Number.isInteger(shock) || shock<5 || shock>50 || shock===35) throw Error('Cần tên, dự đoán và cú sốc phù hợp.');
  const root=path.resolve(__dirname,'..');
  const cli=require.resolve('hardhat/internal/cli/bootstrap.js');
  const run=spawnSync(process.execPath,[cli,'run','--no-compile','scripts/replay.cjs'],{cwd:root,stdio:'inherit',env:{...process.env,PEG_SHOCK:String(shock),PEG_SEED:String(DEFAULT_SEED)}});
  if(run.status!==0) throw Error('Lượt chạy chưa đạt kiểm tra.');
  const receipt=JSON.parse(fs.readFileSync(path.join(root,'results','receipt-'+shock+'.json')));
  const day=receipt.days[1];
  console.log('Mốc 35%:',baselineMint.toFixed(6),'triệu V. Lượt của bạn:',day.actual.mint,'triệu V.');
  note=(await ui.question('Sau khi chạy: dự đoán đúng ở điểm nào, vì sao? ')).trim();
  if(!note) throw Error('Cần nhập nhận xét để lưu nhật ký cá nhân.');
  const timestamp=new Date().toISOString();
  const file=path.join(root,'results','doi-chieu-'+timestamp.replace(/[:.]/g,'-')+'.json');
  fs.writeFileSync(file,JSON.stringify({operatorEntered:who,timestamp,prediction:guess,reflection:note,baselineMint,receipt},null,2));
  console.log('Đã lưu',file);
 }finally{ui.close();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
