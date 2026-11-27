// 纯函数：从 DSH 会话事件里折叠出「按轮/按步」的 token 用量。
// 事件形如 { type, time, data:{ turn, step, usage } } 或 assistant/attempt 的 stream。

export function usageOfEvent(event) {
  const d = event?.data ?? {};
  const u = d.usage;
  if (u && typeof u === 'object') return u;
  if (Array.isArray(d.stream)) {
    for (let i = d.stream.length - 1; i >= 0; i -= 1) {
      const chunk = d.stream[i];
      if (chunk && typeof chunk === 'object' && chunk.usage !== undefined) return chunk.usage;
    }
  }
  return undefined;
}

export function tokensOfUsage(u) {
  if (!u || typeof u !== 'object') return 0;
  const inTok = Number(u.inputTokens ?? u.promptTokens ?? u.input_tokens ?? 0) || 0;
  const outTok = Number(u.outputTokens ?? u.completionTokens ?? u.output_tokens ?? 0) || 0;
  const cacheRead = Number(u.cacheReadTokens ?? u.cache_read_input_tokens ?? 0) || 0;
  const cacheWrite = Number(u.cacheWriteTokens ?? u.cache_creation_input_tokens ?? 0) || 0;
  return inTok + outTok + cacheRead + cacheWrite;
}

/** 聚合：返回 { totalTokens, turns: Map(turn -> {tokens, steps, start, end}) } */
export function aggregateTurns(events) {
  const turns = new Map();
  let total = 0;
  for (const e of events) {
    if (!e || e.type !== 'assistant/message') continue;
    const turn = Number(e.data?.turn);
    if (!Number.isFinite(turn)) continue;
    const u = usageOfEvent(e);
    const t = tokensOfUsage(u);
    if (!t) continue;
    const step = Number(e.data?.step ?? 0) || 0;
    const time = Number(e.time ?? 0);
    const cur = turns.get(turn) ?? { turn, tokens: 0, steps: 0, start: time, end: time };
    cur.tokens += t;
    cur.steps += 1;
    cur.start = Math.min(cur.start, time);
    cur.end = Math.max(cur.end, time);
    turns.set(turn, cur);
    total += t;
  }
  return { totalTokens: total, turns };
}

/** 按 token 排序取前 N 轮 */
export function topTurns(agg, n = 10) {
  return [...agg.turns.values()].sort((a, b) => b.tokens - a.tokens).slice(0, n);
}

/** 只保留指定日期（本地时区）的事件 */
export function filterDay(events, day, tzOffsetMinutes = -new Date().getTimezoneOffset()) {
  const [mm, dd] = String(day).split('-').map(Number);
  return (events || []).filter((e) => {
    const t = Number(e?.time ?? 0);
    if (!t) return false;
    const d = new Date(t + tzOffsetMinutes * 60000);
    return d.getUTCMonth() + 1 === mm && d.getUTCDate() === dd;
  });
}
