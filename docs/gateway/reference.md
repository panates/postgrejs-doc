---
sidebar_position: 10
slug: /guides/gateway/reference
---

# Reference

:::caution Not in a published release yet
postgrejs-gateway and postgrejs-agent ship with postgrejs 3.18.0, which is not released yet.
:::

Most settings have a flag, an environment variable and a key in the TOML configuration file; a
few have only some of these. A flag wins over its variable, and a variable over the file. Durations take
`s`, `m` or `h`, such as `10m`. A variable for a list takes a comma-separated value.

## postgrejs-gateway

- `--config` · `PGGATEWAY_CONFIG`  
  The configuration file.
- `--check`  
  Report every error in the configuration and exit.
- `--print-config`  
  Print the settings in effect, passwords as `***`, and exit.
- `--listen` · `PGGATEWAY_LISTEN` · file: `[listen] address`  
  Address for browsers' connections. Default: `127.0.0.1:8080`.
- `--allow-origin` · `PGGATEWAY_ALLOW_ORIGIN` · file: `[listen] allow_origins`  
  [Pages allowed to connect](./configuration.md#allowed-origins); repeat the flag. Default: none.
- `--tls-cert` · `--tls-key` · `PGGATEWAY_TLS_CERT` · `PGGATEWAY_TLS_KEY` · file: `[listen.tls] cert`, `key`  
  PEM files that turn on `wss://`.
- `--certificate-check-interval` · `PGGATEWAY_CERTIFICATE_CHECK_INTERVAL` · file: `[certificates] check_interval`  
  How often certificate files are checked for renewal. Default: `1m`.
- `--trusted-proxy` · `PGGATEWAY_TRUSTED_PROXY` · file: `[listen] trusted_proxies`  
  [Load balancers](./configuration.md#behind-a-load-balancer) that may name the client. Default: none.
- `--proxy-protocol` · `PGGATEWAY_PROXY_PROTOCOL` · file: `[listen] proxy_protocol`  
  Read the client from a PROXY protocol header. Default: off.
- `--upstream` · `PGGATEWAY_UPSTREAM` · file: `[[upstream]] address`  
  The PostgreSQL server, as `host:port`. In the file, each `[[upstream]]` may also have a `database`.
- `--monitor-url` · `PGGATEWAY_MONITOR_URL` · file: `[[upstream]] monitor_url`, `monitor_url_file`  
  [Watch for locked roles](./sessions.md#locked-and-dropped-roles).
- `--monitor-interval` · `PGGATEWAY_MONITOR_INTERVAL` · file: `[monitor] interval`  
  How often roles are checked. Default: `1m`.
- `--monitor-ca-file` · `PGGATEWAY_MONITOR_CA_FILE` · file: `[monitor] ca_file`  
  Certificates to check monitor servers against.
- `--state-url` · `PGGATEWAY_STATE_URL` · file: `[state] url`, `url_file`  
  The shared [state database](./sessions.md#running-several-gateways).
- `--state-ca-file` · `PGGATEWAY_STATE_CA_FILE` · file: `[state] ca_file`  
  Certificates to check the state database against.
- `--token-lifetime` · `PGGATEWAY_TOKEN_LIFETIME` · file: `[sessions] token_lifetime`  
  How long a session token is accepted. Default: `10m`.
- `--token-renewal` · `PGGATEWAY_TOKEN_RENEWAL` · file: `[sessions] token_renewal`  
  How often a connection gets a fresh token. Default: `6m`.
- `--session-idle` · `PGGATEWAY_SESSION_IDLE` · file: `[sessions] idle`  
  How long a session outlives its last connection. Default: `30m`.
- `--session-lifetime` · `PGGATEWAY_SESSION_LIFETIME` · file: `[sessions] lifetime`  
  How long a session lives in all. Default: `12h`.
- `--connections-per-role` · `PGGATEWAY_CONNECTIONS_PER_ROLE` · file: `[limits] connections_per_role`  
  [Connections one role may hold](./configuration.md#limits). Default: no limit.
- `--handshakes-per-second` · `PGGATEWAY_HANDSHAKES_PER_SECOND` · file: `[limits] handshakes_per_second`  
  New connections per second in all. Default: no limit.
- `--handshakes-per-second-per-address` · `PGGATEWAY_HANDSHAKES_PER_SECOND_PER_ADDRESS` · file: `[limits] handshakes_per_second_per_address`  
  New connections per second from one address. Default: no limit.
- `--allow-passwordless` · `PGGATEWAY_ALLOW_PASSWORDLESS` · file: `[agents] allow_passwordless`  
  Let in [logins without any password](./authentication.md#logins-without-any-password). Default: off.
- `--access-tokens-file` · `PGGATEWAY_ACCESS_TOKENS_FILE` · file: `[access] tokens_file`  
  The [access tokens](./authentication.md#tokens-the-gateway-makes) the gateway made. Default: none.
- file: `[[access.oidc]]` `issuer`, `audience`, `role_claim`, `roles`, `databases`, `ca_file`  
  An [identity provider](./authentication.md#tokens-from-an-identity-provider) whose tokens log in.
  File only; repeat the block for each issuer.
- `--agents-listen` · `PGGATEWAY_AGENTS_LISTEN` · file: `[agents] listen`  
  Address for [agents](./agents.md). Needs a registration keys file.
- `--registration-keys-file` · `PGGATEWAY_REGISTRATION_KEYS_FILE` · file: `[agents] registration_keys_file`  
  The agents' registration keys.
- `--agents-tls-cert` · `--agents-tls-key` · `PGGATEWAY_AGENTS_TLS_CERT` · `PGGATEWAY_AGENTS_TLS_KEY` · file: `[agents.tls] cert`, `key`  
  PEM files for the agents' port.
- `--agents-advertise` · `PGGATEWAY_AGENTS_ADVERTISE` · file: `[agents] advertise`  
  This gateway's direct address for agents, with [several gateways](./agents.md#several-gateways). Needs a state database.
- `--metrics-listen` · `PGGATEWAY_METRICS_LISTEN` · file: `[metrics] listen`  
  Address for [metrics and health checks](./monitoring.md). Default: none.
- `--log-format` · `PGGATEWAY_LOG_FORMAT` · file: `[log] format`  
  `text` or `json`. Default: `text`.
- `--log-level` · `PGGATEWAY_LOG_LEVEL` · file: `[log] level`  
  `error`, `warn`, `info` or `debug`. Default: `info`.

`postgrejs-gateway agent-key <database>...` prints a new [registration key](./agents.md#2-create-a-registration-key)
and the line for the keys file.

`postgrejs-gateway access-token <role> <database>... [--expires <days or date>]` prints a new
[access token](./authentication.md#tokens-the-gateway-makes) and the line for the access token
file.

## postgrejs-agent

- `--config` · `PGAGENT_CONFIG`  
  The configuration file.
- `--check` · `--print-config`  
  As for the gateway.
- `--gateway` · `PGAGENT_GATEWAY` · file: `gateway`  
  The gateway's agents' port, such as `wss://gateway.example.com:9443`.
- `PGAGENT_KEY`  
  The registration key. It has no flag.
- `--key-file` · `PGAGENT_KEY_FILE` · file: `key_file`  
  A file holding the registration key.
- `--ca-file` · `PGAGENT_CA_FILE` · file: `ca_file`  
  Certificates to check the gateway's against.
- `--certificate-check-interval` · `PGAGENT_CERTIFICATE_CHECK_INTERVAL` · file: `certificate_check_interval`  
  How often `--ca-file` is checked for changes. Default: `1m`.
- `--backend-socket` · `PGAGENT_BACKEND_SOCKET` · file: `[backend] socket`  
  PostgreSQL's socket directory or socket file.
- `--backend-address` · `PGAGENT_BACKEND_ADDRESS` · file: `[backend] address`  
  PostgreSQL as `host:port`, instead of a socket.
- `--database` · `PGAGENT_DATABASES` · file: `[backend] databases`  
  Databases to serve; repeat the flag, or `*`.
- `--monitor-url` · `PGAGENT_MONITOR_URL` · file: `[backend] monitor_url`, `monitor_url_file`  
  How the agent reads its server.
- `--monitor-ca-file` · `PGAGENT_MONITOR_CA_FILE` · file: `[backend] monitor_ca_file`  
  Certificates to check the monitor server against.
- `--backend-token-socket` · `PGAGENT_BACKEND_TOKEN_SOCKET` · file: `[backend] token_socket`  
  The route for [token logins](./authentication.md#sign-in-without-a-password).
- `--backend-token-address` · `PGAGENT_BACKEND_TOKEN_ADDRESS` · file: `[backend] token_address`  
  The token route as `host:port`.
- `--validator-socket` · `PGAGENT_VALIDATOR_SOCKET` · file: `[validator] socket`  
  Where the validator module reaches the agent.
- `--validator-group` · `PGAGENT_VALIDATOR_GROUP` · file: `[validator] group`  
  Group id that may use the validator socket.
- `--validator-uid` · `PGAGENT_VALIDATOR_UID` · file: `[validator] uid`  
  PostgreSQL's user id.
- `--metrics-listen` · `PGAGENT_METRICS_LISTEN` · file: `[metrics] listen`  
  Address for metrics and health checks. Default: none.
- `--log-format` · `PGAGENT_LOG_FORMAT` · file: `[log] format`  
  `text` or `json`. Default: `text`.
- `--log-level` · `PGAGENT_LOG_LEVEL` · file: `[log] level`  
  `error`, `warn`, `info` or `debug`. Default: `info`.

The agent's configuration file also starts with `version = 1`. A reload (`SIGHUP`) applies the key,
the CA file and how often it is checked, and the log level; any other change takes a restart.

The settings of the agent inside PostgreSQL are listed on [its own page](./agent-extension.md#configuring).
