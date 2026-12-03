import {expect,it} from 'vitest';
import {DEFAULT_RULES,PRESETS} from './model.ts';
import {monte,sensitivity,wilson,type Sweep} from './jobs.ts';
const config:Sweep={params:{...PRESETS[2].params,panic:.6},shocks:[1],n:20,start:42,rules:DEFAULT_RULES};
it('Wilson 14/20 and interval endpoints',()=>{
  const [lo,hi]=wilson(14,20);
  expect(lo).toBeCloseTo(.4810,3);expect(hi).toBeCloseTo(.8545,3);
  expect(wilson(0,20)[0]).toBe(0);expect(wilson(20,20)[1]).toBe(1);
});
it('Worker Monte Carlo, nested bands and terminal progress',()=>{
  let done=0;
  const result=monte({...config,kind:'monte',pair:[42,48]},n=>done=n);
  expect(done).toBe(20);expect(result.collapsed).toBe(14);
  expect(result.counts.reduce((a,b)=>a+b,0)).toBe(14);
  for(const v of result.series){expect(v.wide[0]).toBeLessThanOrEqual(v.band[0]);expect(v.wide[1]).toBeGreaterThanOrEqual(v.band[1]);}
});
it('Có đúng 36 ô và khớp toàn bộ Bảng 8',()=>{
  const data=sensitivity({...config,kind:'grid',axis:'reserve',single:true},()=>{});
  expect(data.map(v=>v.label)).toEqual(['H','H','H','H','H','H','9','11','13','27','H','H','6','7','7','9','G','G','5','6','6','7','G','G','4','5','5','7','G','G','4','4','5','6','G','G']);
});
