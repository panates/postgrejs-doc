---
sidebar_position: 9
slug: /guides/gateway/reference
---

# Reference

Most settings have a flag, an environment variable and a key in the TOML configuration file; a
few have only some of these. A flag wins over its variable, and a variable over the file. Durations take
`s`, `m` or `h`, such as `10m`. A variable for a list takes a comma-separated value.

Each table gives a setting's names in that order, one per line: the flag, the environment
variable, and the key in the file as `[section] key`.

## postgrejs-gateway

### Configuration file

| Setting | Default | Description |
|---|---|---|
| `--config`<br/>`PGGATEWAY_CONFIG` |  | The configuration file. |
| `--check` |  | Report every error in the configuration and exit. |
| `--print-config` |  | Print the settings in effect, passwords as `***`, and exit. |
| `--service` |  | Run as a [Windows service](./installing.md#windows-services). Only the Service Control Manager gives it; at a prompt it stops with an error. |

### Listener

| Setting | Default | Description |
|---|---|---|
| `--listen`<br/>`PGGATEWAY_LISTEN`<br/>`[listen] address` | `127.0.0.1:8080` | Address for browsers' connections. |
| `--allow-origin`<br/>`PGGATEWAY_ALLOW_ORIGIN`<br/>`[listen] allow_origins` | none | [Pages allowed to connect](./configuration.md#allowed-origins); repeat the flag. |
| `--tls-cert` `--tls-key`<br/>`PGGATEWAY_TLS_CERT` `PGGATEWAY_TLS_KEY`<br/>`[listen.tls] cert`, `key` |  | PEM files that turn on `wss://`. |
| `--certificate-check-interval`<br/>`PGGATEWAY_CERTIFICATE_CHECK_INTERVAL`<br/>`[certificates] check_interval` | `1m` | How often certificate files are checked for renewal. |
| `--trusted-proxy`<br/>`PGGATEWAY_TRUSTED_PROXY`<br/>`[listen] trusted_proxies` | none | [Load balancers](./configuration.md#load-balancers) that may name the client. |
| `--proxy-protocol`<br/>`PGGATEWAY_PROXY_PROTOCOL`<br/>`[listen] proxy_protocol` | off | Read the client from a PROXY protocol header. |

### Upstreams

| Setting | Default | Description |
|---|---|---|
| `--upstream`<br/>`PGGATEWAY_UPSTREAM`<br/>`[[upstream]] address` |  | The PostgreSQL server, as `host:port`. In the file, each `[[upstream]]` may also have a `database`. |
| `--monitor-url`<br/>`PGGATEWAY_MONITOR_URL`<br/>`[[upstream]] monitor_url`, `monitor_url_file` |  | [Watch for locked roles](./configuration.md#locked-and-dropped-roles). |
| `--monitor-interval`<br/>`PGGATEWAY_MONITOR_INTERVAL`<br/>`[monitor] interval` | `1m` | How often roles are checked. |
| `--monitor-ca-file`<br/>`PGGATEWAY_MONITOR_CA_FILE`<br/>`[monitor] ca_file` |  | Certificates to check monitor servers against. |

### Sessions

| Setting | Default | Description |
|---|---|---|
| `--session-idle`<br/>`PGGATEWAY_SESSION_IDLE`<br/>`[sessions] idle` | `30m` | How long a session outlives its last connection. |
| `--session-lifetime`<br/>`PGGATEWAY_SESSION_LIFETIME`<br/>`[sessions] lifetime` | `12h` | How long a session lives in all. |
| `--token-lifetime`<br/>`PGGATEWAY_TOKEN_LIFETIME`<br/>`[sessions] token_lifetime` | `10m` | How long a session token is accepted. |
| `--token-renewal`<br/>`PGGATEWAY_TOKEN_RENEWAL`<br/>`[sessions] token_renewal` | `6m` | How often a connection gets a fresh token. |
| `--state-url`<br/>`PGGATEWAY_STATE_URL`<br/>`[state] url`, `url_file` |  | The shared [state database](./configuration.md#state-database). |
| `--state-ca-file`<br/>`PGGATEWAY_STATE_CA_FILE`<br/>`[state] ca_file` |  | Certificates to check the state database against. |

### Limits

| Setting | Default | Description |
|---|---|---|
| `--connections`<br/>`PGGATEWAY_CONNECTIONS`<br/>`[limits] connections` | `10000` | [Connections open at once](./configuration.md#limits), in all. |
| `--connections-per-address`<br/>`PGGATEWAY_CONNECTIONS_PER_ADDRESS`<br/>`[limits] connections_per_address` | `256` | Connections open at once from one address. |
| `--connections-per-role`<br/>`PGGATEWAY_CONNECTIONS_PER_ROLE`<br/>`[limits] connections_per_role` | no limit | [Connections one role may hold](./configuration.md#limits). |
| `--handshakes-per-second`<br/>`PGGATEWAY_HANDSHAKES_PER_SECOND`<br/>`[limits] handshakes_per_second` | no limit | New connections per second in all. |
| `--handshakes-per-second-per-address`<br/>`PGGATEWAY_HANDSHAKES_PER_SECOND_PER_ADDRESS`<br/>`[limits] handshakes_per_second_per_address` | no limit | New connections per second from one address. |

### Access

| Setting | Default | Description |
|---|---|---|
| `--allow-passwordless`<br/>`PGGATEWAY_ALLOW_PASSWORDLESS`<br/>`[agents] allow_passwordless` | off | Let in [unauthenticated logins](./authentication.md#unauthenticated-logins). |
| `--access-tokens-file`<br/>`PGGATEWAY_ACCESS_TOKENS_FILE`<br/>`[access] tokens_file` | none | The [access tokens](./authentication.md#gateway-issued-tokens) the gateway made. |
| `[[access.oidc]]` `issuer`, `audience`, `role_claim`, `roles`, `databases`, `ca_file` |  | An [identity provider](./authentication.md#identity-provider-tokens) whose tokens log in. File only; repeat the block for each issuer. |

### Agents

| Setting | Default | Description |
|---|---|---|
| `--agents-listen`<br/>`PGGATEWAY_AGENTS_LISTEN`<br/>`[agents] listen` |  | Address for [agents](./agents.md). Needs a registration keys file. |
| `--registration-keys-file`<br/>`PGGATEWAY_REGISTRATION_KEYS_FILE`<br/>`[agents] registration_keys_file` |  | The agents' registration keys. |
| `--agents-tls-cert` `--agents-tls-key`<br/>`PGGATEWAY_AGENTS_TLS_CERT` `PGGATEWAY_AGENTS_TLS_KEY`<br/>`[agents.tls] cert`, `key` |  | PEM files for the agents' port. |
| `--agents-advertise`<br/>`PGGATEWAY_AGENTS_ADVERTISE`<br/>`[agents] advertise` |  | This gateway's direct address for agents, with [multiple gateways](./configuration.md#agents-across-gateways). Needs a state database. |

### Metrics and logs

| Setting | Default | Description |
|---|---|---|
| `--metrics-listen`<br/>`PGGATEWAY_METRICS_LISTEN`<br/>`[metrics] listen` | none | Address for [metrics and health checks](./monitoring.md). |
| `--log-format`<br/>`PGGATEWAY_LOG_FORMAT`<br/>`[log] format` | `text` | `text` or `json`. |
| `--log-level`<br/>`PGGATEWAY_LOG_LEVEL`<br/>`[log] level` | `info` | `error`, `warn`, `info` or `debug`. |

### Commands

| Command | Description |
|---|---|
| `postgrejs-gateway agent-key <database>...` | Prints a new [registration key](./agents.md#2-registration-key) and the line for the keys file. |
| `postgrejs-gateway access-token <role> <database>... [--expires <days or date>]` | Prints a new [access token](./authentication.md#gateway-issued-tokens) and the line for the access token file. |

## postgrejs-agent

### Configuration file

| Setting | Default | Description |
|---|---|---|
| `--config`<br/>`PGAGENT_CONFIG` |  | The configuration file. |
| `--check` `--print-config` `--service` |  | As for the gateway. |

### Gateway connection

| Setting | Default | Description |
|---|---|---|
| `--gateway`<br/>`PGAGENT_GATEWAY`<br/>`gateway` |  | The gateway's agents' port, such as `wss://gateway.example.com:9443`. |
| `PGAGENT_KEY` |  | The registration key. It has no flag. |
| `--key-file`<br/>`PGAGENT_KEY_FILE`<br/>`key_file` |  | A file holding the registration key. |
| `--ca-file`<br/>`PGAGENT_CA_FILE`<br/>`ca_file` |  | Certificates to check the gateway's against. |
| `--certificate-check-interval`<br/>`PGAGENT_CERTIFICATE_CHECK_INTERVAL`<br/>`certificate_check_interval` | `1m` | How often `--ca-file` is checked for changes. |

### Database

| Setting | Default | Description |
|---|---|---|
| `--backend-socket`<br/>`PGAGENT_BACKEND_SOCKET`<br/>`[backend] socket` |  | PostgreSQL's socket directory or socket file. |
| `--backend-address`<br/>`PGAGENT_BACKEND_ADDRESS`<br/>`[backend] address` |  | PostgreSQL as `host:port`, instead of a socket. |
| `--database`<br/>`PGAGENT_DATABASES`<br/>`[backend] databases` |  | Databases to serve; repeat the flag, or `*`. |
| `--monitor-url`<br/>`PGAGENT_MONITOR_URL`<br/>`[backend] monitor_url`, `monitor_url_file` |  | How the agent reads its server. |
| `--monitor-ca-file`<br/>`PGAGENT_MONITOR_CA_FILE`<br/>`[backend] monitor_ca_file` |  | Certificates to check the monitor server against. |

### Session tickets

| Setting | Default | Description |
|---|---|---|
| `--backend-token-socket`<br/>`PGAGENT_BACKEND_TOKEN_SOCKET`<br/>`[backend] token_socket` |  | The route for [token logins](./authentication.md#session-tickets). |
| `--backend-token-address`<br/>`PGAGENT_BACKEND_TOKEN_ADDRESS`<br/>`[backend] token_address` |  | The token route as `host:port`. |
| `--validator-socket`<br/>`PGAGENT_VALIDATOR_SOCKET`<br/>`[validator] socket` |  | Where the validator module reaches the agent. |
| `--validator-group`<br/>`PGAGENT_VALIDATOR_GROUP`<br/>`[validator] group` |  | Group id that may use the validator socket. |
| `--validator-uid`<br/>`PGAGENT_VALIDATOR_UID`<br/>`[validator] uid` |  | PostgreSQL's user id. |

### Metrics and logs

| Setting | Default | Description |
|---|---|---|
| `--metrics-listen`<br/>`PGAGENT_METRICS_LISTEN`<br/>`[metrics] listen` | none | Address for metrics and health checks. |
| `--log-format`<br/>`PGAGENT_LOG_FORMAT`<br/>`[log] format` | `text` | `text` or `json`. |
| `--log-level`<br/>`PGAGENT_LOG_LEVEL`<br/>`[log] level` | `info` | `error`, `warn`, `info` or `debug`. |

The agent's configuration file also starts with `version = 1`. A reload (`SIGHUP`) applies the key,
the CA file and how often it is checked, and the log level; any other change takes a restart.

The settings of the agent inside PostgreSQL are listed under [Extension settings](./agents.md#extension-settings).
