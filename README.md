# dsh-token-attribution

[![npm](https://img.shields.io/npm/v/dsh-token-attribution.svg)](https://www.npmjs.com/package/dsh-token-attribution)
[![license](https://img.shields.io/badge/license-MIT-263146?style=flat-square)](./LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D20-4b6fff?style=flat-square)](https://nodejs.org)

**Per-turn token attribution for DeepSeek Harness.** It answers «which turn spent the tokens»
instead of «how many tokens did this session use» — the gap left by cross-session dashboards.

**English** · [中文文档](#中文文档)

> `dsh-token-usage-stats` tells you the total. It cannot tell you that turn #298 cost 1.01M
> tokens over 13 tool steps. This plugin reads the session event log and folds each
> `assistant/message` usage into a per-turn, per-step table.

## What it shows

| View | Command | Answers |
|---|---|---|
| Per turn | `dsh-token-report --session latest --top 10` | Which turn was the most expensive? |
| Filtered day | `dsh-token-report --day 11-27` | What did today cost, turn by turn? |
| JSON | `dsh-token-report --json` | Feed it into your own dashboard |
| Periodic log | plugin (every 30 min) | Top N turns written to the DSH log |

## Install

```bash
# as a plugin
dsh plugin --profile <name> add dsh-token-attribution

# CLI without install
npx dsh-token-attribution --session latest
```

## CLI

```bash
dsh-token-report \
  --home ~/.dsh \
  --session latest        # or a session id / id fragment
  --day 11-27             # optional
  --top 10
  --json
```

Output:

```
  会话 session-f5984e92-… (11-27)：32 轮 / 13.30M tokens
      轮次     tokens  步数  时间
       298    1.013M    13  10:45
       287    0.804M    10  08:34
```

## Plugin config

```yaml
- insert:
    - id: dsh-token-attribution
      name: 'dsh-token-attribution'
      config:
        intervalMin: 30   # 0 = run once at startup
        topN: 3
```

## What it does NOT do

- It does not know which **QQ message** triggered a turn — that attribution lives in the
  QQ bridge (`token-usage.jsonl` has `wake/qseq/trigger`). This plugin works on plain DSH.
- It does not split a turn into per-message costs: one turn can cover several batched messages.
- It does not modify logs or config.

## Compatibility

- DSH `>= 0.2.1-rc.3 < 0.3.0`
- Node `>= 20` (native zstd on 22.15+; otherwise the `zstd` CLI is used)

## License

MIT © 2026 HOHOLI

---

## 中文文档

**DSH 按轮 token 归因插件。** 回答「哪一轮最贵」，而不是「这个会话一共用了多少」。

### 为什么需要它

`dsh-token-usage-stats` 给的是总量和趋势；但排查「为什么今天这么贵」时，你需要知道：

- 哪一轮花了 1M
- 这一轮走了多少步工具调用
- 是首答贵，还是补刀/回复检查贵

### 用法

```bash
dsh-token-report --session latest --day 11-27 --top 10
```

输出：

```
  会话 session-… (11-27)：32 轮 / 13.30M tokens
      轮次     tokens  步数  时间
       298    1.013M    13  10:45
```

### 插件

```yaml
- insert:
    - id: dsh-token-attribution
      name: 'dsh-token-attribution'
      config:
        intervalMin: 30
        topN: 3
```

启动时和每 30 分钟把「今天最贵的 3 轮」写进 DSH 日志。

### 边界

- **不知道是哪条 QQ 消息触发的**：那层归因在 QQ 桥接（`token-usage.jsonl` 的 `wake/qseq/trigger`）
- **不能把一轮拆成多条消息**：一次唤醒可能批量处理多条
- **只读**：不改日志、不改配置

### 兼容

- DSH `>= 0.2.1-rc.3 < 0.3.0`
- Node `>= 20`（22.15+ 用原生 zstd，否则调用 `zstd` CLI）

### 许可

MIT © 2026 HOHOLI
