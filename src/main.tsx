import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity,ChartNoAxesCombined,Database,FlaskConical,Grid3X3,Layers,Link2,Moon,Sun} from 'lucide-react';
import {PRESETS} from './model.ts';
import {Simulation,type Shared} from './simulation.tsx';
import {MonteCarlo,Sensitivity} from './analysis.tsx';
import {MarketPage} from './market-page.tsx';
import {Blockchain} from './blockchain.tsx';
import {Theory} from './theory.tsx';
import './styles.css';

const pages=[{id:'theory',label:'Tổng quan',icon:Layers,title:'Mất neo và rút tiền hàng loạt',desc:'Stablecoin thuật toán dưới cú sốc thanh khoản'},
{id:'sim',label:'Mô phỏng',icon:Activity,title:'Mô phỏng stablecoin',desc:'Theo dõi tác động của cú sốc bán lên giá, niềm tin và quỹ dự trữ.'},
{id:'mc',label:'Monte Carlo',icon:ChartNoAxesCombined,title:'Monte Carlo',desc:'Phân phối kết cục khi giữ nguyên điều kiện thị trường.'},
{id:'grid',label:'Độ nhạy',icon:Grid3X3,title:'Độ nhạy của kết quả',desc:'Thay đổi giả định và quan sát ranh giới sụp đổ.'},
{id:'data',label:'Dữ liệu thật',icon:Database,title:'Dữ liệu thị trường',desc:'Đối chiếu mô hình với giá quan sát và theo dõi neo giá.'},
{id:'chain',label:'Blockchain',icon:Link2,title:'Quyết toán trên Blockchain',desc:'Kiểm chứng từng bước trên mạng Hardhat cục bộ.'}] as const;
type Page=typeof pages[number]['id'];
const getPage=()=>pages.find(page=>page.id===location.hash.slice(1))?.id??'sim';
function App(){
  const [tab,select]=useState<Page>(getPage);
  const [light,setLight]=useState(()=>{try{return localStorage.getItem('peglab-theme')==='light';}catch{return false;}});
  const [scenario,setScenario]=useState<Shared>({params:{...PRESETS[1].params,seed:42},shocks:[1]});
  useEffect(()=>{const handler=()=>select(getPage());window.addEventListener('hashchange',handler);return ()=>window.removeEventListener('hashchange',handler);},[]);
  useEffect(()=>{document.documentElement.dataset.theme=light?'light':'dark';try{localStorage.setItem('peglab-theme',light?'light':'dark');}catch{/* private storage */}},[light]);
  const current=pages.find(page=>page.id===tab)!;
  return <><a className="skip" href="#content" onClick={e=>{e.preventDefault();document.getElementById('content')?.focus();}}>Đến nội dung</a><header className="top"><div className="wrap top-inner">
    <a className="brand" href="#sim"><span><Activity size={22}/></span><b>PegLab</b></a>
    <nav aria-label="Các trang PegLab">{pages.map(p=><a href={'#'+p.id} key={p.id} aria-current={p.id===tab?'page':undefined}><p.icon size={17}/>{p.label}</a>)}</nav>
    <button className="btn icon" onClick={()=>setLight(!light)} aria-label={light?'Bật giao diện tối':'Bật giao diện sáng'}>{light?<Moon size={19}/>:<Sun size={19}/>}</button>
  </div></header><main className="wrap stack" id="content" tabIndex={-1}>
    <section className="hero"><div className="intro"><span className="course">PTIT / NHÓM 13</span><h1>{current.title}</h1><p>{current.desc}</p></div><FlaskConical className="hero-icon" size={73} strokeWidth={1}/></section>
    {tab==='theory'&&<Theory/>}
    {tab==='sim'&&<Simulation scenario={scenario} setScenario={setScenario} light={light}/>}
    {tab==='mc'&&<MonteCarlo scenario={scenario} setScenario={setScenario} light={light}/>}
    {tab==='grid'&&<Sensitivity scenario={scenario} setScenario={setScenario} light={light}/>}
    {tab==='data'&&<MarketPage light={light}/>}
    {tab==='chain'&&<Blockchain scenario={scenario} setScenario={setScenario} light={light}/>}
  </main><footer className="wrap footer">PegLab · Tiền số và Công nghệ Blockchain</footer></>;
}
createRoot(document.getElementById('root')!).render(<App/>);
if(import.meta.env.PROD&&'serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    void navigator.serviceWorker.register(new URL('sw.js',document.baseURI)).catch(()=>{/* local server remains usable */});
  });
}
