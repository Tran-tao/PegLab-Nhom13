import {expect,it} from 'vitest';
import {align,parseHistoryCSV} from './market.ts';
import {fit} from './jobs.ts';
it('UTC alignment and missing values, no interpolation or invented dates',()=>{
  const rows=parseHistoryCSV('date,asset,price\n2022-05-01,UST,1\n2022-05-03,UST,0.98');
  expect(align('2022-05-01',3,rows.series.UST).map(x=>x.price)).toEqual([1,null,.98]);
  expect(()=>parseHistoryCSV('date,asset,price\n2022-02-30,UST,1')).toThrow();
});
it('fit selection uses training only',()=>{
  const points=Array.from({length:20},(_,day)=>({day,price:day<12?.9:.7}));
  const one=fit({kind:'fit',points,split:12,shockDay:8},()=>{});
  const two=fit({kind:'fit',points:points.map(p=>p.day<12?p:{...p,price:.1}),split:12,shockDay:8},()=>{});
  expect(one.winner).toEqual(two.winner);
  expect(one.test.rmse).not.toEqual(two.test.rmse);
});
