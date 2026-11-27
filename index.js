// dsh-token-attribution —— DSH host 插件：定时把「今天最贵的几轮」写进日志。
// 只读会话日志，不修改任何状态。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';
import { aggregateTurns, topTurns, filterDay } from './lib/report.js';

const log = (ctx, level, msg) => {
  const line = `[dsh-token-report] ${msg}`;
  try { ctx?.logger?.[level]?.(line); } catch { /* ignore */ }
  console.log(line);
};

function listSessionFiles(home) {
  const dir = path.join(home, 'sessions');
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const ws of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!ws.isDirectory()) continue;
    const wsDir = path.join(dir, ws.name);
    for (const s of fs.readdirSync(wsDir, { withFileTypes: true })) {
      if (!s.isDirectory()) continue;
      const f = path.join(wsDir, s.name, 'session.v4.jsonl.zstd');
      if (fs.existsSync(f)) out.push({ id: s.name, file: f, mtime: fs.statSync(f).mtimeMs });
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

function readEvents(file) {
  let raw;
  if (typeof zlib.zstdDecompressSync === 'function') raw = zlib.zstdDecompressSync(fs.readFileSync(file));
  else raw = execSync(`zstd -dc "${file}"`, { maxBuffer: 512 * 1024 * 1024 });
  const events = [];
  for (const line of raw.toString('utf8').split('\n')) {
    if (!line.trim()) continue;
    try { events.push(JSON.parse(line)); } catch { /* skip */ }
  }
  return events;
}

export const name = 'dsh-token-attribution';

export function apply(ctx, config = {}) {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  const topN = Number(config.topN) || 3;
  const intervalMin = Number.isFinite(Number(config.intervalMin)) ? Number(config.intervalMin) : 30;

  const tick = () => {
    try {
      const files = listSessionFiles(home);
      if (!files.length) return;
      const today = new Date();
      const day = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const agg = aggregateTurns(filterDay(readEvents(files[0].file), day));
      if (!agg.turns.size) return;
      const top = topTurns(agg, topN);
      log(ctx, 'info', `会话 ${files[0].id} 今日 ${agg.turns.size} 轮 / ${(agg.totalTokens / 1e6).toFixed(2)}M tokens；最贵：${top.map((t) => `#${t.turn}=${(t.tokens / 1e3).toFixed(0)}k`).join(' ')}`);
    } catch (e) {
      log(ctx, 'warn', `统计失败：${e?.message ?? e}`);
    }
  };

  tick();
  let timer;
  if (intervalMin > 0) {
    timer = setInterval(tick, intervalMin * 60000);
    timer.unref?.();
  }
  return () => { if (timer) clearInterval(timer); };
}
