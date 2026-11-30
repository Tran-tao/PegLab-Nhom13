import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, initialState, MAX_DAYS, PRESETS, runStudy, systemStatus } from '../src/model.js';

const [, stress, collapse] = PRESETS;
const floor = path => Math.min(...path.map(day => day.price));
const roughly = (actual, expected, eps = 1e-8) => assert.ok(Math.abs(actual - expected) < eps, [actual, expected].join(' ≠ '));

test('all three presets produce their intended price regimes', () => {
  const stablePath = runStudy(PRESETS[0].params);
  const stressPath = runStudy(stress.params);
  const collapsePath = runStudy(collapse.params);
  assert.ok(floor(stablePath) > 0.95 && stablePath[100].price >= .999);
  assert.ok(Math.abs(floor(stressPath) - .88) < .01 && stressPath[100].price >= .999);
  assert.equal(systemStatus(stressPath[1]), 'warning');
  assert.equal(systemStatus(collapsePath[5]), 'collapse');
  assert.ok(collapsePath[100].price < 1e-8 && collapsePath[100].volatilePrice < 1e-8);
  assert.ok(collapsePath.slice(5).every(point => point.collapsed));
});

test('accounting balances and caps at extreme parameter combinations', () => {
  for (const supply of [100,1000]) for (const capital of [200,2000])
    for (const reserve of [0,80]) for (const whale of [5,50])
      for (const panic of [.1,2]) for (const cap of [5,100]) {
        const params = { supply, capital, reserve, whale, panic, cap };
        const path = runStudy(params);
        for (let day = 1; day <= MAX_DAYS; day++) {
          const prev = path[day-1], next = path[day];
          for (const n of [next.price,next.confidence,next.retail,next.liquidity,next.arbitrage,next.pool])
            assert.ok(n >= 0 && n <= 1);
          for (const value of Object.values(next).filter(v => typeof v === 'number'))
            assert.ok(Number.isFinite(value) && value >= 0);
          assert.ok(next.burn <= prev.supply * cap/100 + 1e-8);
          assert.ok(next.buyback <= next.burn + 1e-8);
          roughly(next.supply, prev.supply - next.burn);
          roughly(next.reserve, prev.reserve - next.buyback * Math.max(.15, prev.price));
          roughly(next.volatileSupply, prev.volatileSupply + next.mint);
          roughly(next.mint * Math.max(1e-9, prev.volatilePrice), next.burn - next.buyback);
        }
      }
});

test('the engine is deterministic, starts at peg and handles unscheduled or repeated shocks', () => {
  let sample = initialState(stress.params);
  sample = advance(sample, stress.params);
  assert.equal(sample.price, 1);
  assert.equal(sample.burn, 0);
  const firstShock = advance(sample, stress.params, true);
  assert.ok(firstShock.price < 1 && firstShock.whale > 0);
  assert.ok(advance(firstShock, stress.params, true).whale > 0);
  assert.deepEqual(runStudy(stress.params), runStudy(stress.params));
  const end = runStudy(stress.params).at(-1);
  assert.strictEqual(advance(end, stress.params, true), end);
});
