import {expect,it} from 'vitest';
import {encodeSettlement,funding,parseReceipt,rowError,rowPass,TOLERANCE} from './ledger.ts';
import {PRESETS,runStudy} from './model.ts';
import sample from '../public/data/receipt-35.json';
import full from '../public/data/full-collapse.json';

it('mẫu gốc và đầy đủ đều trong dung sai 0,000005 triệu',()=>{
  for(const input of [sample,full]){
    const receipt=parseReceipt(input);
    expect(receipt.days.every(rowPass)).toBe(true);
    expect(Math.max(...receipt.days.map(rowError))).toBeLessThan(TOLERANCE);
    expect(receipt.checks).toHaveLength(3);
  }
  expect(parseReceipt(full).days).toHaveLength(100);
  expect(()=>parseReceipt({...sample,chainId:1})).toThrow();
  expect(()=>parseReceipt({...sample,days:sample.days.slice().reverse()})).toThrow();
  expect(rowPass({...full.days[0],expected:{...full.days[0].expected,supply:0}})).toBe(false);
});
it('phát lại fixed-point qua 100 ngày của ba kịch bản',()=>{
  for(const preset of PRESETS){
    const path=runStudy(preset.params);
    let state=funding(path[0]);
    for(let i=1;i<path.length;i++){
      const result=encodeSettlement(state,path[i-1],path[i],preset.params.cap);
      state=result.expected;
      for(const field of ['supply','volatileSupply','reserve'] as const){
        expect(Math.abs(Number(state[field])/1e12-path[i][field])).toBeLessThanOrEqual(TOLERANCE);
      }
      expect(Math.abs(Number(result.minted)/1e12-path[i].mint)).toBeLessThanOrEqual(TOLERANCE);
    }
  }
});
