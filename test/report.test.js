import test from 'node:test';
import assert from 'node:assert/strict';
import { usageOfEvent, tokensOfUsage, aggregateTurns, topTurns, filterDay } from '../lib/report.js';

const ev = (turn, step, usage, time = 1795747671878) => ({ type: 'assistant/message', time, data: { turn, step, usage } });

test('usageOfEvent：直接 usage 与 stream 尾部', () => {
  assert.deepEqual(usageOfEvent(ev(1, 0, { inputTokens: 10, outputTokens: 5 })), { inputTokens: 10, outputTokens: 5 });
  const e = { type: 'assistant/attempt', data: { stream: [{}, { usage: { inputTokens: 7 } }] } };
  assert.deepEqual(usageOfEvent(e), { inputTokens: 7 });
});

test('tokensOfUsage：各种字段名', () => {
  assert.equal(tokensOfUsage({ inputTokens: 10, outputTokens: 5 }), 15);
  assert.equal(tokensOfUsage({ promptTokens: 10, completionTokens: 5 }), 15);
  assert.equal(tokensOfUsage({ input_tokens: 1, output_tokens: 2, cache_read_input_tokens: 3 }), 6);
  assert.equal(tokensOfUsage(null), 0);
});

test('aggregateTurns：同轮多步累加', () => {
  const agg = aggregateTurns([ev(1, 0, { inputTokens: 100 }), ev(1, 1, { inputTokens: 50 }), ev(2, 0, { inputTokens: 10 })]);
  assert.equal(agg.turns.size, 2);
  assert.equal(agg.turns.get(1).tokens, 150);
  assert.equal(agg.turns.get(1).steps, 2);
  assert.equal(agg.totalTokens, 160);
});

test('topTurns：按 tokens 降序', () => {
  const agg = aggregateTurns([ev(1, 0, { inputTokens: 10 }), ev(2, 0, { inputTokens: 100 })]);
  assert.deepEqual(topTurns(agg, 1).map((t) => t.turn), [2]);
});

test('filterDay：按本地日期筛', () => {
  const day = { type: 'assistant/message', time: Date.UTC(2026, 10, 27, 3, 0, 0), data: { turn: 1, step: 0, usage: { inputTokens: 1 } } };
  const other = { ...day, time: Date.UTC(2026, 10, 26, 3, 0, 0) };
  assert.equal(filterDay([day, other], '11-27', 480).length, 1);
});

