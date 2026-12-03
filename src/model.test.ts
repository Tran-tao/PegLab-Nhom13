import {describe, expect, it} from 'vitest';
import {PRESETS, runStudy, sampleStudy, summarizeSamples, type Params} from './model.ts';

const min = (path:ReturnType<typeof runStudy>)=>Math.min(...path.map(r=>r.price));
const recovery=(path:ReturnType<typeof runStudy>)=>path.find(p=>p.day>0&&p.price>=.99)?.day;
function near(real:number, reference:number, tolerance=.00005) {
  expect(Math.abs(real-reference)).toBeLessThanOrEqual(tolerance);
}

describe('Nghiệm thu báo cáo · seed 42',()=>{
  it('sốc mạnh',()=>{
    const p = runStudy(PRESETS[2].params);
    near(p[1].price,.814); near(p[2].price,.8489); near(p[2].volatilePrice,4.3388);
    near(p[2].confidence,.371,.0005); near(p[2].mint,6.900,.0005);
    expect(p.find(r=>r.collapsed)?.day).toBe(4); expect(p[1].reserve).toBe(0);
  });
  it('phục hồi chậm và ổn định',()=>{
    const p=runStudy(PRESETS[1].params), s=runStudy(PRESETS[0].params);
    near(p[1].price,.8791); near(p[1].confidence,.915,.0005); near(p[1].reserve,72.5);
    near(min(p),.8791); near(min(s),.9721);
    expect([recovery(p),recovery(s)]).toEqual([20,5]);
  });
  it('Monte Carlo, quỹ đạo seed 42 và 48',()=>{
    const params={...PRESETS[2].params,panic:.6};
    const ensemble=summarizeSamples(Array.from({length:20},(_,i)=>sampleStudy(params,[1],42+i)));
    expect(ensemble.collapsed).toBe(14);
    expect(ensemble.samples[0].collapseDay).toBe(19);
    near(Math.min(...ensemble.samples[6].prices),.814);
    near(ensemble.samples[6].prices[100],1);
    expect(ensemble.samples[6]).toEqual(sampleStudy(params,[1],48));
  });
  it('64 tổ hợp biên × 100 ngày · bảo toàn ví, V, và tồn kho S',()=>{
    const ranges=[[100,1000],[200,2000],[0,80],[5,50],[.1,2],[5,100]];
    for(let i=0;i<64;i++){
      const [supply,capital,reserve,whale,panic,cap]=ranges.map((x,j)=>x[(i>>j)&1]);
      const params:Params={supply,capital,reserve,whale,panic,cap};
      const path=runStudy(params);
      expect(path.length).toBe(101);
      path.forEach(day=>{
        for(const val of Object.values(day)) if(typeof val==='number') expect(Number.isFinite(val)&&val>=-1e-10).toBe(true);
        const s=[...day.agents.retail,...day.agents.whale].reduce((sum,v)=>sum+v.s,0);
        const v=day.agents.arbitrage.reduce((sum,w)=>sum+w.v,0);
        near(s+day.marketS,day.supply,1e-8); near(v,day.volatileSupply,1e-8);
        expect(Object.values(day.agents).flat().every(wallet =>
          Object.values(wallet).every(value=>Number.isFinite(value)&&value>=-1e-10)
        )).toBe(true);
      });
    }
  });
});
