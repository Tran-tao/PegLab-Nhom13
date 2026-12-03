import {useEffect,useMemo,useRef,useState} from 'react';
import {RefreshCw,Upload} from 'lucide-react';
import {Progress} from './analysis.tsx';
import {type FitResult} from './jobs.ts';
import {PRESETS,runStudy} from './model.ts';
import {align,ASSETS,dateUTC,freshHistory,freshTape,HISTORY_START,loadCache,local,parseHistoryCSV,saveCache,USDC_START,type Provenance,type Snapshot,type Tape} from './market.ts';
import {useWorker} from './useWorker.ts';
import {axes,Badge,Chart,COLORS,Help,num,Panel,Stat} from './ui.tsx';

function timestamp(value:string){
  return new Date(value).toLocaleString('vi-VN',{timeZone:'UTC'})+' UTC';
}
function Source({data}:{data:Provenance}){
  return <Badge actual>Dữ liệu thật · {data.provider} · {timestamp(data.retrieved)}</Badge>;
}
function useSnapshot(name:string){
  const [data,save]=useState<Snapshot|null>(null),[error,fail]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    local<Snapshot>(name,controller.signal).then(save).catch(()=>{if(!controller.signal.aborted)fail('Không mở được snapshot. Bạn có thể nhập CSV để tiếp tục.');});
    return ()=>controller.abort();
  },[name]);
  return {data,error};
}
export function MarketPage({light}:{light:boolean}){
  const [tab,setTab]=useState('terra'),[csvData,importCSV]=useState<Snapshot|null>(null),[csvError,fail]=useState('');
  return <div className="stack"><div className="tabs">{[['terra','Backtest Terra'],['usdc','Đối chứng USDC'],['live','Theo dõi neo']].map(([id,name])=>
    <button className="btn" key={id} aria-pressed={id===tab} onClick={()=>setTab(id)}>{name}</button>)}</div>
    {tab!=='live'&&<Panel title="Nguồn quan sát" subtitle="Có thể dùng CSV của bạn cho tài sản cần đối chiếu.">
      <label className="field file"><Upload size={15}/> Nhập CSV<input type="file" accept=".csv,text/csv" onChange={async e=>{
        const file=e.target.files?.[0];
        if(!file)return;
        try{if(file.size>2*1024*1024)throw Error('CSV tối đa 2 MB.');importCSV(parseHistoryCSV(await file.text()));fail('');}
        catch(err){fail(err instanceof Error?err.message:'CSV không hợp lệ.');}
        finally{e.target.value='';}
      }}/></label>
      <p>CSV dùng các cột <code>date,asset,price</code>. Ngày UTC theo YYYY-MM-DD, mã UST, LUNA hoặc USDC và giá USD dùng dấu chấm thập phân.</p>
      {csvData&&<button className="btn ghost" onClick={()=>{importCSV(null);fail('');}}>Quay lại snapshot đi kèm</button>}
      {csvError&&<p className="error" role="alert">{csvError}</p>}
    </Panel>}
    {tab==='terra'&&<Backtest key={csvData?.retrieved??'snapshot'} light={light} imported={csvData}/>}
    {tab==='usdc'&&<Usdc light={light} imported={csvData}/>}
    {tab==='live'&&<Live light={light}/>}
  </div>;
}

function Backtest({light,imported}:{light:boolean;imported:Snapshot|null}){
  const terra=useSnapshot('terra'),[draft,D]=useState(12),[split,S]=useState(12);
  const data=imported??terra.data, worker=useWorker<FitResult>();
  const original=useMemo(()=>runStudy(PRESETS[2].params,19,[8]),[]);
  const ust=align(HISTORY_START,20,data?.series.UST??[]),luna=align(HISTORY_START,20,data?.series.LUNA??[]),dates=ust.map(o=>o.date.slice(5));
  const train=ust.slice(0,draft).filter(r=>r.price!==null).length,test=ust.slice(draft).filter(r=>r.price!==null).length;
  const result=worker.result;
  return <div className="stack">
    <Panel title="UST và LUNA · 01–20/05/2022" action={data&&<Source data={data}/>}
      subtitle="Giữ đúng điểm quan sát gần 00:00 UTC trong phạm vi ba giờ. Khoảng thiếu hiện đứt đoạn.">
      {terra.error&&!imported&&<p className="error">{terra.error}</p>}{!data&&!terra.error&&<div className="skeleton" aria-label="Đang tải snapshot"/>}
      {data&&<>
        {ust.every(o=>o.price===null)&&<p className="error">Nguồn hiện tại thiếu UST trong cửa sổ. Hãy nhập CSV có giá UST để hiệu chỉnh.</p>}
        <div className="chips"><Badge>Mô phỏng · PegLab</Badge><span className="muted">Ngày sốc cố định 09/05. Giá LUNA thật nằm trên trục phải.</span></div>
        <Chart label="Giá UST và LUNA quan sát chồng đường giá stablecoin PegLab" light={light} png option={{
          ...axes(dates,light),grid:{top:47,left:58,right:57,bottom:38},legend:{top:4},tooltip:{trigger:'axis'},
          yAxis:[{type:'value',name:'UST / S',max:1.08},{type:'value',name:'LUNA',splitLine:{show:false}}],
          series:[
            {type:'line',name:'UST · dữ liệu thật',data:ust.map(r=>r.price),connectNulls:false,itemStyle:{color:COLORS.real}},
            {type:'line',name:'LUNA · dữ liệu thật',yAxisIndex:1,data:luna.map(r=>r.price),itemStyle:{color:COLORS.other},symbol:'none'},
            {type:'line',name:'S · giả định gốc',data:original.map(r=>r.price),lineStyle:{type:'dashed'},itemStyle:{color:COLORS.original},symbol:'none'},
            ...(result?[{type:'line' as const,name:'S · hiệu chỉnh',data:result.curve,itemStyle:{color:COLORS.sim},symbol:'none',
              markLine:{silent:true,symbol:'none',label:{formatter:'Bắt đầu test'},data:[{xAxis:dates[split]}]}}]:[]),
          ],
        }}/>
        {data.url&&<p><a className="under" href={data.url} target="_blank" rel="noreferrer">Mở nguồn API của snapshot</a></p>}
      </>}
    </Panel>
    <Panel title="Hiệu chỉnh trên tập train, đánh giá trên tập test"
      subtitle="Grid search thay tỷ lệ dự trữ, độ nhạy và cường độ bán. Seed 42 và ngày sốc đề xuất cố định.">
      <label className="field">Số ngày đầu dùng để hiệu chỉnh <output>{draft} ngày</output><input type="range" min={9} max={15} value={draft} onChange={e=>D(Number(e.target.value))}/></label>
      <p>Train 01–{String(draft).padStart(2,'0')}/05 ({train} mốc) · Test {String(draft+1).padStart(2,'0')}–20/05 ({test} mốc)</p>
      <button className="btn primary" disabled={train<3||test<3||!!worker.progress} onClick={()=>{S(draft);worker.run({kind:'fit',points:ust,split:draft,shockDay:8});}}>Hiệu chỉnh 125 cấu hình</button>
      <Progress {...worker}/>
      {result&&<div className="stack">
        <div className="scroll"><table><thead><tr><th>Cấu hình</th><th>Dự trữ</th><th>α</th><th>Sốc bán</th><th>RMSE test</th><th>MAE test</th></tr></thead>
          <tbody>{([[result.original,result.originalTest,'Giả định gốc'],[result.winner,result.test,'Hiệu chỉnh']] as const).map(([p,s,label])=>
            <tr key={label}><td>{label}</td><td>{p.reserve}%</td><td>{p.panic}</td><td>{p.whale}%</td><td>{num(s.rmse,4)}</td><td>{num(s.mae,4)}</td></tr>)}</tbody></table></div>
        <div className="stat-grid">
          <Stat label="RMSE train" description="Căn bình phương sai số trung bình trên các điểm dùng để chọn tham số." value={num(result.train.rmse,4)}/>
          <Stat label="RMSE test" description="Sai số trên các ngày có quan sát và nằm ngoài tập train." value={num(result.test.rmse,4)}/>
          <Stat label="RMSE của đường 1 USD" description="Mốc so sánh đặt giá cố định 1 USD trong suốt cửa sổ test." value={num(result.test.baselineRmse,4)}/>
        </div>
        <p><b>{result.test.rmse<result.originalTest.rmse?'Hiệu chỉnh giảm RMSE test':result.test.rmse>result.originalTest.rmse?'Hiệu chỉnh làm tăng RMSE test':'Hai cấu hình cho RMSE test bằng nhau'}.</b> So sánh với đường giá cố định 1 USD ở bảng chỉ số phía trên.</p>
        <p className="muted">Kết quả dùng {result.train.n} mốc train và {result.test.n} mốc test. Hiệu chỉnh theo giá UST. Giá V là token trừu tượng của PegLab, còn LUNA là chuỗi quan sát riêng. Ngày sự kiện đã biết trước nên đây là đối chiếu hồi cứu có điều kiện.</p>
      </div>}
    </Panel>
  </div>;
}

function Usdc({light,imported}:{light:boolean;imported:Snapshot|null}){
  const base=useSnapshot('usdc'),terra=useSnapshot('terra');
  const u=imported?.series.USDC?imported:base.data,t=imported?.series.UST?imported:terra.data;
  const usdc=align(USDC_START,8,u?.series.USDC??[]),ust=align('2022-05-08',8,t?.series.UST??[]);
  const count=usdc.filter(r=>r.price!==null).length;
  return <Panel title="USDC trong sự kiện SVB · tháng 3/2023" subtitle="So quỹ đạo sự kiện theo số ngày kể từ hai mốc quan sát, 09/03/2023 và 08/05/2022.">
    <div className="chips">{u&&<Source data={u}/>} {t&&t.retrieved!==u?.retrieved&&<Source data={t}/>}</div>
    {(base.error||terra.error)&&<p className="error">{base.error||terra.error}</p>}
    {!u&&!base.error&&<div className="skeleton" aria-label="Đang tải dữ liệu USDC"/>}
    {!!count&&<><Chart label="Dữ liệu thật USDC SVB và UST Terra theo ngày tương đối" light={light} option={{...axes(usdc.map(v=>v.day),light,'USD'),tooltip:{trigger:'axis'},series:[
      {type:'line',name:'USDC · 03/2023',data:usdc.map(v=>v.price),itemStyle:{color:COLORS.real},markLine:{silent:true,symbol:'none',data:[{yAxis:1}]}},
      {type:'line',name:'UST · 05/2022',data:ust.map(v=>v.price),itemStyle:{color:COLORS.other}},
    ]}}/><p>Đáy theo các mốc có quan sát của USDC là {num(Math.min(...usdc.flatMap(x=>x.price===null?[]:[x.price])),4)} USD. Các mốc theo ngày có thể bỏ qua đáy trong ngày.</p></>}
    {u&&!count&&<p className="error">Thiếu quan sát USDC. Vui lòng cung cấp CSV với giá USDC tháng 3/2023.</p>}
    <p>USDC có tài sản dự trữ và cơ chế đổi USD. Thông cáo Circle ngày 13/03/2023 cung cấp bối cảnh khoản dự trữ tại SVB. <a className="under" href="https://www.circle.com/pressroom/3-3-billion-of-usdc-reserve-risk-removed-dollar-de-peg-closes" target="_blank" rel="noreferrer">Thông cáo Circle</a></p>
  </Panel>;
}
function Live({light}:{light:boolean}){
  const [tape,T]=useState<Tape|null>(()=>loadCache('tape')),[history,H]=useState<Snapshot|null>(()=>loadCache('history')),[threshold,Q]=useState(50);
  const [error,E]=useState(''),[busy,B]=useState(false),[source,S]=useState('Snapshot hoặc cache');
  const pending=useRef<AbortController|null>(null);
  async function refresh(){
    pending.current?.abort();
    const abort=new AbortController();
    pending.current=abort;B(true);E('');
    const [quotes,series]=await Promise.allSettled([freshTape(abort.signal),freshHistory(abort.signal)]);
    if(abort.signal.aborted)return;
    if(quotes.status==='fulfilled'){T(quotes.value);saveCache('tape',quotes.value);S('API · vừa làm mới');}
    else{E('Không cập nhật được giá qua API. Nếu có, bảng dùng cache hoặc snapshot gần nhất.');S('Snapshot hoặc cache');}
    if(series.status==='fulfilled'){H(series.value);saveCache('history',series.value);}
    else E(previous=>(previous+' Không cập nhật được sparkline. Giữ lịch sử đã tải nếu có.').trimStart());
    B(false);
  }
  useEffect(()=>{
    const abort=new AbortController();
    local<Tape>('stablecoins',abort.signal).then(value=>T(old=>!old||Date.parse(old.retrieved)<Date.parse(value.retrieved)?value:old)).catch(()=>{});
    local<Snapshot>('stable-history',abort.signal).then(value=>H(old=>!old||Date.parse(old.retrieved)<Date.parse(value.retrieved)?value:old)).catch(()=>{});
    void refresh();
    const clock=window.setInterval(()=>void refresh(),120000);
    return ()=>{abort.abort();pending.current?.abort();window.clearInterval(clock);};
  },[]);
  return <Panel title="Theo dõi neo giá" subtitle={source+' · làm mới mỗi 2 phút khi tab mở'} action={<button className="btn" disabled={busy} onClick={refresh}><RefreshCw size={15}/> Làm mới</button>}>
    <div className="chips">{tape&&<Source data={tape}/>} {history&&<Source data={history}/>}</div>
    <label className="field">Cảnh báo khi |lệch neo| vượt bps <Help text="Một bps bằng 0,01%. Độ lệch có dấu bằng (giá − 1) × 10.000."/><input type="number" min={0} max={10000} value={threshold} onChange={e=>Q(Math.max(0,Math.min(10000,Number(e.target.value))))}/></label>
    {error&&<p className="error" role="status">{error}</p>}
    {busy&&!tape&&<div className="skeleton" aria-label="Đang tải giá stablecoin"/>}
    {tape?<div className="scroll"><table><thead><tr><th>Stablecoin</th><th>Giá USD</th><th>Lệch neo</th><th>Vốn hóa ước tính</th><th>Giá trong 30 ngày</th></tr></thead>
      <tbody>{ASSETS.map(id=>{
        const a=tape.assets.find(x=>x.id===id), values=history?.series[id]??[];
        const bps=a?.price==null?null:(a.price-1)*1e4;
        return <tr key={id}><th>{a?.symbol??id}</th><td>{a?.price==null?'—':num(a.price,6)}</td>
          <td>{bps===null?'—':<span className={Math.abs(bps)>threshold?'flag':''}>{num(bps,1)} bps {Math.abs(bps)>threshold?'· Cảnh báo':''}</span>}</td>
          <td>{a?.price==null||a.circulating===null?'—':num(a.price*a.circulating/1e9,2)+' tỷ USD'}</td>
          <td>{values.length?<div className="spark"><Chart label={`Dữ liệu thật · ${a?.symbol??id} · ${history?.provider} · ${history?.retrieved}`} light={light} height={54} option={{
            grid:{left:1,right:1,top:3,bottom:3},xAxis:{type:'category',show:false,data:values.map(v=>dateUTC(v.t))},yAxis:{type:'value',show:false,scale:true},
            tooltip:{trigger:'axis'},series:[{type:'line',name:a?.symbol??id,data:values.map(v=>v.p),symbol:'none',itemStyle:{color:COLORS.real}}]}}/></div>:'—'}</td></tr>;
      })}</tbody></table></div>:!busy&&<p className="error">Chưa có giá theo dõi. Hãy mở lại khi API khả dụng hoặc dùng CSV quan sát ở tab lịch sử.</p>}
    <p>Vốn hóa ước tính bằng giá nhân cung lưu hành do DefiLlama trả về. Dấu thời gian là lúc lấy dữ liệu, vì API spot chưa cung cấp thời điểm giao dịch cho từng giá.</p>
  </Panel>;
}
