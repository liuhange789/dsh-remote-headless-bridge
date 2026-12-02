# dsh-remote-headless-bridge

让 DSH 跑在服务器上，通过 HTTP API 触发隔离会话、获取结果。不绑定任何云服务。适合 CI 流程、定时任务、外部系统集成。

**English one-liner:** Headless/remote session bridge over HTTP for DSH — trigger isolated sessions via a token-guarded HTTP API, no cloud binding, built for CI, cron jobs and external system integration.

## 架构

```
+----------------+        POST /v1/run          +---------------------------+
|  CI / 定时任务  |  -------------------------->  |  DSH 宿主 (服务器/无头)    |
|  外部系统/脚本  |     Bearer <TOKEN>            |  dsh-remote-headless-     |
+----------------+                               |  bridge 插件              |
       ^                                         |  127.0.0.1:7666           |
       |        JSON { output, toolCalls,        +-------------+-------------+
       +--------- sessionId }                                  |
                                                   隔离会话 (isolated
                                                   session, 上下文不残留)
```

## 安全部署说明（必读）

- **明文 HTTP**：本插件不启用 TLS，仅限**回环或私网**环境使用。默认绑定 `127.0.0.1`。
- **公网暴露必须叠加反向代理**：如需从公网访问，请置于 Nginx/Caddy 等反向代理的 TLS 层之后，并在代理层配置访问控制。
- **拒绝不安全启动**：绑定非回环地址且令牌缺失或为内置默认值时，插件会**拒绝启动**并输出修复指引。
- **限流聚合的已知限制**：反向代理后多个调用方共享同一代理来源地址，桥接器的失败锁定（10 次/60 秒）会按代理地址聚合计数，一个调用方的连续鉴权失败可能导致共享该代理地址的其他调用方被临时锁定。
- 令牌比较使用恒定时间算法；审计日志不记录令牌与 prompt 明文。

## 环境变量

| 名称 | 默认值 | 范围 | 说明 |
|---|---|---|---|
| `DSH_BRIDGE_PORT` | `7666` | 1–65535 | HTTP 监听端口 |
| `DSH_BRIDGE_HOST` | `127.0.0.1` | 回环集合 `{127.0.0.1, ::1, localhost}` 判定为安全 | 监听地址；非回环值要求强令牌 |
| `DSH_BRIDGE_TOKEN` | （未配置） | 建议随机 ≥16 字符 | Bearer Token；非回环监听时必填且不得为内置默认值 |
| `DSH_BRIDGE_MAX_CONCURRENT` | `3` | 1–32 | 并发会话上限，超限立即拒绝（不排队） |
| `DSH_BRIDGE_DSH_BIN` | `dsh` | 任意可执行路径 | 无宿主会话 API 时降级调用的 DSH CLI 路径 |

## API

### `POST /v1/run`（需鉴权）

```json
{ "prompt": "帮我总结这段代码", "timeout": 120000 }
```

- `prompt`：必填，1–32768 字符，非纯空白
- `timeout`：可选，整数毫秒，范围 [10000, 600000]，默认 120000

成功响应（200）：

```json
{ "output": "...", "toolCalls": 2, "sessionId": "uuid" }
```

超时与内部错误按 200 + 错误包络返回（业务失败与传输失败解耦，便于 CI 重试）。

### `GET /health`（无鉴权）

```json
{ "status": "ok", "uptimeSeconds": 42 }
```

排空期间返回 503 + `"shutting_down"`。

## 调用示例

curl：

```bash
curl -X POST http://127.0.0.1:7666/v1/run \
  -H "Authorization: Bearer $DSH_BRIDGE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"prompt": "帮我总结这段代码", "timeout": 30000}'
```

PowerShell：

```powershell
Invoke-RestMethod -Uri http://127.0.0.1:7666/v1/run -Method Post `
  -Headers @{ Authorization = "Bearer $env:DSH_BRIDGE_TOKEN" } `
  -ContentType "application/json" `
  -Body '{"prompt": "帮我总结这段代码", "timeout": 30000}'
```

## 错误码

| error | HTTP 状态 | 含义 |
|---|---|---|
| `unauthorized` | 401 | 令牌缺失或不匹配（连续 10 次失败锁定 60 秒） |
| `invalid_request` | 400 | JSON/prompt/timeout 校验失败 |
| `not_found` | 404 | 未知路径或方法 |
| `request_too_large` | 413 | 请求体超过 1MB |
| `rate_limited` | 429 | 来源被临时锁定 |
| `shutting_down` | 503 | 服务正在关闭 |
| `session_limit` | 200 包络 | 并发已达上限，立即拒绝 |
| `timeout` | 200 包络 | 会话超时，已被终止 |
| `internal_error` | 200 包络 | 内部错误 |

## 生命周期

- 启动：配置校验失败时拒绝启动并输出修复指引（不抛异常、不阻断宿主）。
- 优雅关闭：停止接入 → 限时 30 秒排空在途请求与会话 → 强制终止 → 端口释放（Windows 下端口不残留）。

## 安装

```bash
npm i dsh-remote-headless-bridge
```

要求 Node.js ≥ 18。运行时零外部依赖（仅 `node:*` 内置模块）。

## License

MIT