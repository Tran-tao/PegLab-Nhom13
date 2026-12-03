import {useState} from 'react';
import {ArrowRight,Coins,Flame,Wallet} from 'lucide-react';
import {money,num,Panel,pct,Stat} from './ui.tsx';

export function Theory(){
  const [p,P]=useState(.9),[drop,D]=useState(.15),[fee,F]=useState(0),[risk,R]=useState(2/3);
  const base=1-p-fee, expected=base-drop*risk, limit=drop>0?base/drop:null;
  return <div className="stack"><Panel title="Từ mất neo đến rút tiền hàng loạt" subtitle="Stablecoin thuật toán · Cơ chế quy đổi S/V">
    <div className="mechanism"><div><Wallet/><h3>Mua stablecoin S</h3><p>Khi S dưới 1 USD, arbitrageur cân nhắc mua với giá chiết khấu.</p></div><ArrowRight className="arrow"/>
      <div><Flame/><h3>Đốt S</h3><p>Quỹ mua và đốt S trước. Lệnh quy đổi chịu trần đốt còn lại và giới hạn thanh khoản.</p></div><ArrowRight className="arrow"/>
      <div><Coins/><h3>Nhận token V</h3><p>Giá V có thể giảm trước khi bán xong. Áp lực bán và rút pool có thể lấn át lực mua.</p></div></div>
  </Panel><Panel title="Máy tính lợi nhuận arbitrage" subtitle="Bảng lợi ích mục 1.4 · Trên mỗi 1 S được mua và đổi">
    <div className="form-grid">
      <label className="field">Giá mua S (USD)<input type="number" min={0} max={1} step=".01" value={p} onChange={e=>P(Math.min(1,Math.max(0,Number(e.target.value))))}/></label>
      <label className="field">V giảm giá trong kịch bản xấu (%)<input type="number" min={0} max={100} step="1" value={Math.round(drop*100)} onChange={e=>D(Math.min(100,Math.max(0,Number(e.target.value)))/100)}/></label>
      <label className="field">Chi phí (USD)<input type="number" min={0} step=".01" value={fee} onChange={e=>F(Math.max(0,Number(e.target.value)))}/></label>
      <label className="field">Xác suất kịch bản xấu π (%)<input type="number" min={0} max={100} step=".1" value={Math.round(risk*1e4)/100} onChange={e=>R(Math.min(100,Math.max(0,Number(e.target.value)))/100)}/></label>
    </div>
    <div className="stat-grid"><Stat label="Công thức" description="Lợi nhuận kỳ vọng bằng 1 trừ giá mua, chi phí và phần mất giá kỳ vọng."
      value={<span className="short">{num(base)} − {num(drop)}π</span>}/><Stat label="Lợi nhuận kỳ vọng" description="Đơn vị USD trên một stablecoin S." value={money(Math.abs(expected)<1e-12?0:expected,4)}/><Stat label="Xác suất hòa vốn" description="Ngưỡng π tại đó lợi nhuận kỳ vọng bằng 0." value={limit===null||limit<0||limit>1?'Ngoài khoảng':pct(limit,2)} tone="gold"/></div>
    <p className="muted">Với giá S = 0,90 USD, V giảm 15% và chi phí bằng 0, lợi nhuận kỳ vọng là 0,10 − 0,15π. Điểm hòa vốn là π = 2/3.</p>
  </Panel><Panel title="Giới hạn của mô hình">
    <p>500 tác tử dùng ngưỡng hành vi giả định, với lệnh gộp theo ngày. Giá S bị chặn trong [0, 1]. Hệ số hồi neo do mô hình đặt. Giá có sàn 0 và cờ sụp đổ có tính hấp thụ. Monte Carlo đo kết quả theo giả định và các seed đã lấy mẫu. Khoảng Wilson mô tả bất định do lấy mẫu.</p>
  </Panel></div>;
}
