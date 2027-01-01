---
sidebar_position: 7
slug: /guides/gateway/monitoring
---

# Monitoring

## Logs

The gateway writes a line when it starts listening, one for each connection opened and closed, and
one for each login with its result:

```
connection 3 logged in as alice to shop, session <id>
connection 3 login as alice to shop failed
```

- `--log-format json` writes each line as a JSON object, with the event's name and its details as
  fields (`event`, `connection`, `role`, `database`, `session`) and the sentence in `msg`. Use it
  for a log collector.
- `--log-level` sets the least severe event written: `error`, `warn`, `info` (default) or `debug`.
  A reload applies a new level.

The agent takes the same two options (`PGAGENT_LOG_FORMAT`, `PGAGENT_LOG_LEVEL`).

Under systemd the log goes to the journal (`journalctl -u postgrejs-gateway`). A
[Windows service](./installing.md#windows-services) writes it to
`%ProgramData%\postgrejs\logs\postgrejs-gateway.log` or `postgrejs-agent.log`, a line for each
event with the time in UTC and the level in front. Past 10 MiB the file is renamed to
`postgrejs-gateway.1.log` and a new one is started; four old files are kept.

The [agent inside PostgreSQL](./agents.md#agent-inside-postgresql) runs as a background
worker of the server, and writes to the server's log, each line starting with `postgrejs-agent:`. Errors and
warnings appear as `WARNING`, the rest as `LOG`, and debug lines when `log_min_messages` is `debug1`
or lower. On PostgreSQL 19, where `log_min_messages` can have a level for each type of process, the
worker follows the one for `bgworker`, for example `log_min_messages = 'warning,bgworker:debug1'`.

The worker does not appear in `pg_stat_activity`. It registers with the gateway as
`<host>/postgresql-<pid>`, so the gateway's log names its process.

## Metrics and health checks

```toml
[metrics]
listen = "127.0.0.1:9090"
```

`--metrics-listen` opens a separate plain-HTTP port for monitoring. Keep it off the internet: on the
loopback address, or on an address only your cluster reaches. Without it there are no metrics.
Changing it takes a restart.

| Path | Answers |
|---|---|
| `/metrics` | Metrics in Prometheus' text format. |
| `/healthz` | `200` whenever the process is running. Point a liveness check, which restarts a hung process, here. |
| `/readyz` | `503` with the reason when the gateway should get no new connections: it is shutting down, or its [state database](./configuration.md#state-database) does not answer within two seconds. Point the load balancer's check here. |

### Gateway metrics

- `postgrejs_gateway_connections`  
  Connections open now.
- `postgrejs_gateway_relayed_bytes_total{direction}`  
  Bytes relayed, `to_server` and `to_client`.
- `postgrejs_gateway_sessions`  
  Sessions in this gateway's memory.
- `postgrejs_gateway_agents`  
  Agents connected to this gateway.
- `postgrejs_gateway_handshakes_refused_total{limit}`  
  Connections dropped by a [rate limit](./configuration.md#limits), `per_address` or `in_all`.
- `postgrejs_gateway_connections_refused_total{limit}`  
  Connections dropped by a [cap on open connections](./configuration.md#limits), `per_address` or `in_all`.
- `postgrejs_gateway_certificate_expiry_timestamp_seconds{listener}`  
  When the certificate of the browsers' port (`relay`) and of the agents' port (`agents`) expires, in Unix seconds.
- `postgrejs_gateway_events_total{event}`  
  Every logged event by name, such as `login`, `login_failed`, `role_limited`, `origin_refused` and `token_refused`, counted even when the log level hides it.
- `postgrejs_gateway_info{version}`  
  Always 1; the label is the version.

No metric carries a role, a database or a client address. To be warned two weeks before a
certificate expires:

```
postgrejs_gateway_certificate_expiry_timestamp_seconds - time() < 14 * 86400
```

### Agent metrics

The agent program takes the same option (`--metrics-listen`, `PGAGENT_METRICS_LISTEN`). Its
`/readyz` answers `200` while it has a tunnel to at least one gateway.

- `postgrejs_agent_tunnel_up{gateway}`  
  1 or 0 for each gateway the agent connects to.
- `postgrejs_agent_connections`  
  Connections open now.
- `postgrejs_agent_relayed_bytes_total{direction}`  
  Bytes relayed, `to_server` and `to_proxy`.
- `postgrejs_agent_events_total{event}`  
  Every logged event by name.
- `postgrejs_agent_info{version}`  
  Always 1; the label is the version.

The [agent inside PostgreSQL](./agents.md#agent-inside-postgresql) serves no metrics: watch PostgreSQL itself.
