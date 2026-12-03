import {useEffect,useRef,useState} from 'react';
import {Download,Link2,Play,Upload} from 'lucide-react';
import type {SharedProps} from './simulation.tsx';
import {connect,deploy,FIELDS,parseReceipt,replay,rowError,rowPass,TOLERANCE,type LedgerReceipt} from './ledger.ts';
import {local} from './market.ts';
import {Badge,csv,download,Help,num,Panel,Stat} from './ui.tsx';

const pretty={supply:'Cung S',volatileSupply:'Cung V',reserve:'Dự trữ',mint:'V đúc'};
export function Blockchain({scenario}:SharedProps){
  const [receipt,save]=useState<LedgerReceipt|null>(null),[working,work]=useState(''),[error,fail]=useState(''),[mode,setMode]=useState<'live'|'saved'>('saved');
  const userStarted=useRef(false);
  const [details,D]=useState(true);
  useEffect(()=>{
    const abort=new AbortController();
    local<unknown>('receipt-35',abort.signal).then(result=>{if(!userStarted.current)save(parseReceipt(result));}).catch(()=>{});
    return ()=>abort.abort();
  },[]);
  async function example(name:string){
    userStarted.current=true;
    try{save(parseReceipt(await local<unknown>(name)));setMode('saved');fail('');}
    catch{fail('Không tải được biên nhận mẫu. Có thể nhập JSON từ thư mục Blockchain/results.');}
  }
  async function action(kind:'deploy'|'replay'){
    userStarted.current=true; work(kind);fail('');
    let provider;
    try {
      try {provider=await connect('/api/hardhat');}
      catch {provider=await connect('http://127.0.0.1:8545');}
      if(kind==='deploy'){save(await deploy(provider,scenario.params,scenario.shocks));setMode('live');}
      else if(receipt)save(await replay(provider,receipt,save));
    }catch(err){fail((err instanceof Error?err.message:String(err)).slice(0,300)+' Kiểm tra npm run node trong thư mục Blockchain và RPC cổng 8545.');}
    finally{provider?.destroy();work('');}
  }
  function exportReceipts(receipt:LedgerReceipt){
    const rows=receipt.days.map(row=>{
      const values=Object.fromEntries(FIELDS.flatMap(key=>[[key+'_chain',row.actual[key]],[key+'_js',row.expected[key]]]));
      return {day:row.day,block:row.block,tx:row.tx,gas:row.gas,pass:rowPass(row),...values};
    });
    download('PegLab-settled.csv',csv(rows),'text/csv');
  }
  const total=receipt?.days.length??0, ok=receipt?.days.filter(rowPass).length??0;
  return <div className="stack"><Panel title="Kết nối Hardhat · chain ID 31337" subtitle="Triển khai theo seed và lịch sốc đang đặt ở trang Mô phỏng.">
    <div className="toolbar">
      <button className="btn primary" disabled={!!working} onClick={()=>action('deploy')}><Link2 size={16}/> Deploy PegLedger</button>
      <button className="btn" disabled={!!working||mode!=='live'||!receipt||total===100} onClick={()=>action('replay')}><Play size={16}/> Phát lại 100 ngày</button>
      <label className="btn file"><Upload size={15}/> Nhập receipt JSON<input className="sr-only" type="file" aria-label="Nhập receipt JSON" accept=".json,application/json" disabled={!!working} onChange={async e=>{
        const file=e.target.files?.[0];if(!file)return;
        userStarted.current=true;
        try{if(file.size>2*1024*1024)throw Error('JSON tối đa 2 MB.');save(parseReceipt(JSON.parse(await file.text())));fail('');setMode('saved');}
        catch(err){fail(err instanceof Error?err.message:'JSON không hợp lệ.');}
        finally{e.target.value='';}
      }}/></label>
    </div>
    <div className="toolbar"><button className="btn ghost" disabled={!!working} onClick={()=>example('full-collapse')}>Biên nhận mẫu 100 ngày</button>
      <button className="btn ghost" disabled={!!working} onClick={()=>example('receipt-35')}>Biên nhận gốc 2 ngày</button></div>
    {working&&<div role="status"><p>{working==='deploy'?'Đang triển khai PegLedger…':`Đã có ${total}/100 biên nhận…`}</p>{working==='replay'&&<progress value={total} max={100} aria-label="Tiến độ ghi Blockchain"/>}</div>}
    {error&&<p className="error" role="alert">{error}</p>}
    <p>Hardhat chạy cục bộ tại <code>http://127.0.0.1:8545</code>. Trên web, nút Deploy dùng biến thể <code>PegLedgerPrecise</code> với 12 chữ số fixed-point để giảm sai số tích lũy. Biên nhận mẫu của hợp đồng gốc dùng 6 chữ số.</p>
    <details><summary>Cách khởi động node</summary><pre className="code">cd Blockchain{'\n'}npm ci{'\n'}npm run node</pre></details>
  </Panel>{receipt&&<>
    <div className="stat-grid">
      <Stat label="Ngày đã quyết toán" value={total} description="Số biên nhận hiện có."/>
      <Stat label="Ngày khớp dung sai" value={`${ok}/${total}`} description="Cả bốn chỉ số mỗi ngày phải khớp JavaScript trong 0,000005 triệu đơn vị."/>
      <Stat label="Sai số tuyệt đối lớn nhất" value={total?Math.max(...receipt.days.map(rowError)).toExponential(2):'—'} description="Sai số lớn nhất trên bốn chỉ tiêu, theo triệu token hoặc triệu USD."/>
    </div>
    <Panel title="Biên nhận và đối chiếu" action={<Badge>{mode==='live'?'Giao dịch Hardhat vừa chạy':'Biên nhận Hardhat đã lưu'}</Badge>}
      subtitle={receipt.params?`Seed ${receipt.params.seed??42} · sốc ${receipt.params.whale}% · α ${receipt.params.panic} · dự trữ ${receipt.params.reserve}%`:'Thông số kịch bản không có trong biên nhận.'}>
      <div className="addresses"><div>Hợp đồng <code>{receipt.address}</code></div><div>Giao dịch deploy <code>{receipt.deployment}</code></div></div>
      <div className="toolbar">
        <button className="btn ghost" onClick={()=>download('PegLab-receipt.json',JSON.stringify(receipt,null,2),'application/json')}><Download size={15}/> JSON</button>
        <button className="btn ghost" onClick={()=>exportReceipts(receipt)}><Download size={15}/> CSV</button>
        <button className="btn ghost" aria-pressed={details} onClick={()=>D(!details)}>Hiện JS tham chiếu</button>
        <Help text={`Dung sai ${TOLERANCE} triệu đơn vị. Biên nhận nhập chỉ được tái kiểm tra theo số liệu bên trong file.`}/>
      </div>
      <div className="scroll receipt"><table><thead><tr><th>Ngày</th><th>Khối</th><th>Tx hash</th><th>Gas</th><th>Sự kiện</th>{FIELDS.map(key=><th key={key}>{pretty[key]}</th>)}<th>Đối chiếu</th></tr></thead><tbody>{receipt.days.map(row=><tr key={row.day}>
        <td>{row.day}</td><td>{row.block}</td><td><code title={row.tx}>{row.tx.slice(0,13)}…</code></td><td>{row.gas}</td><td>{row.event??'Settled · mẫu'}</td>
        {FIELDS.map(key=><td key={key}>{num(row.actual[key],6)}{details&&<small className="subcell">JS {num(row.expected[key],6)}</small>}</td>)}
        <td><b className={rowPass(row)?'pass':'flag'}>{rowPass(row)?'PASS':'FAIL'}</b></td>
      </tr>)}</tbody></table></div>
    </Panel>
    <Panel title="Ba phép thử từ chối" subtitle="Gọi mô phỏng trên node. Giao dịch lỗi không được gửi đi.">
      {receipt.checks.length?<ul className="checks">{receipt.checks.map(check=><li key={check.name}><strong>{check.name}</strong><code>{check.reason}</code><b className={check.pass===false?'flag':'pass'}>{check.pass===false?'FAIL':check.pass?'PASS':'Đã ghi trong biên nhận'}</b></li>)}</ul>:<p>Chờ phát lại hoàn tất để chạy đối chứng.</p>}
    </Panel>
  </>}</div>;
}
