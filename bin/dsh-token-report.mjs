#!/usr/bin/env node
// dsh-token-report —— 按轮/按步查看 DSH 会话的 token 用量（CLI）。
// 数据源：DSH 会话事件日志（session.v4.jsonl.zstd），不依赖 QQ 桥接。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';
import { aggregateTurns, topTurns, filterDay } from '../lib/report.js';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const HOME = opt('home', process.env.DSH_HOME || path.join(os.homedir(), '.dsh'));
const SESSION = opt('session', 'latest');
const DAY = opt('day', '');
const TOP = Number(opt('top', 10));
const JSON_OUT = args.includes('--json');
const SESSIONS_DIR = path.join(HOME, 'sessions');

function listSessionFiles() {
  if (!fs.existsSync(SESSIONS_DIR)) return [];
  const out = [];
  for (const ws of fs.readdirSync(SESSIONS_DIR, { withFileTypes: true })) {
    if (!ws.isDirectory()) continue;
    const wsDir = path.join(SESSIONS_DIR, ws.name);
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

const files = listSessionFiles();
if (!files.length) {
  console.log('  没有找到会话日志（$DSH_HOME/sessions）');
  process.exit(1);
}
let target;
if (SESSION === 'latest') target = files[0];
else target = files.find((f) => f.id === SESSION) ?? files.find((f) => f.id.includes(SESSION));
if (!target) {
  console.log(`  找不到会话 ${SESSION}`);
  process.exit(1);
}

let events = readEvents(target.file);
if (DAY) events = filterDay(events, DAY);
const agg = aggregateTurns(events);
const top = topTurns(agg, TOP);

if (JSON_OUT) {
  console.log(JSON.stringify({ session: target.id, totalTokens: agg.totalTokens, turns: top }, null, 2));
} else {
  console.log(`  会话 ${target.id}${DAY ? ` (${DAY})` : ''}：${agg.turns.size} 轮 / ${(agg.totalTokens / 1e6).toFixed(2)}M tokens`);
  console.log(`  ${'轮次'.padStart(6)}  ${'tokens'.padStart(9)}  ${'步数'.padStart(4)}  时间`);
  for (const t of top) {
    const hh = new Date(t.start).toLocaleTimeString('zh-CN', { hour12: false });
    console.log(`  ${String(t.turn).padStart(6)}  ${(t.tokens / 1e6).toFixed(3).padStart(8)}M  ${String(t.steps).padStart(4)}  ${hh}`);
  }
}
