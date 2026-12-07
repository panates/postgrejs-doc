---
sidebar_position: 7
slug: /guides/gateway/agent-extension
---

# Agent inside PostgreSQL

:::caution Not in a published release yet
The `postgrejs_agent` extension comes with postgrejs 3.18.0, which is not released yet. It needs
PostgreSQL 18 on Linux.
:::

The [agent](./agents.md) can also run inside PostgreSQL, as a background worker of the
`postgrejs_agent` extension, instead of as a program of its own:

- PostgreSQL starts it with the server, restarts it five seconds after a failure, and stops it with
  the server. There is no service to install.
- [Sign-in without a password](./authentication.md#sign-in-without-a-password) needs no separate module and no socket: the
  extension brings its own validator.
- It runs the same code as the `postgrejs-agent` program, and the gateway treats it the same way.

It has two costs. The extension must be in `shared_preload_libraries`, which takes a server
restart, and managed PostgreSQL services do not let you load it at all; use the program there. Run
either the extension or the program for a server, never both.

## Installing

Each release attaches the extension for Linux `x86_64` and `aarch64` as
`postgrejs_agent-<tag>-pg18-<arch>-linux-gnu.tar.gz`, with a `.sha256` file to check it against.
Copy `postgrejs_agent.so` into the directory `pg_config --pkglibdir` prints.

To build it yourself, install Rust, libclang and the PostgreSQL 18 server headers (`libclang-dev`,
`clang` and `postgresql-server-dev-18` on Debian and Ubuntu), then run, in the `gateway` directory
of [panates/postgrejs](https://github.com/panates/postgrejs):

```bash
PGRX_PG_CONFIG_PATH=/usr/lib/postgresql/18/bin/pg_config cargo build --release -p postgrejs-agent-extension
```

This writes `target/release/libpostgrejs_agent.so`; install it as `postgrejs_agent.so`.

## Configuring

Add to `postgresql.conf` and restart the server:

```
shared_preload_libraries = 'postgrejs_agent'
postgrejs_agent.gateway = 'wss://gateway.example.com:9443'
postgrejs_agent.key_file = '/etc/postgresql/postgrejs-agent.key'
postgrejs_agent.databases = 'shop, accounting'
```

The settings match the agent program's options. Only a superuser can read them.

| Setting | Meaning |
|---|---|
| `postgrejs_agent.gateway` | The gateway's agents' port, as `--gateway`. |
| `postgrejs_agent.key_file` | The file holding the registration key. The server's OS user must be able to read it. The key itself is never a setting. |
| `postgrejs_agent.databases` | Comma-separated databases to serve, or `*`. |
| `postgrejs_agent.ca_file` | Certificates to check the gateway's against, as `--ca-file`. |
| `postgrejs_agent.certificate_check_interval` | How often `ca_file` is checked for changes, such as `'5min'`. Default `60s`. |
| `postgrejs_agent.backend_socket` | The server's socket. Default: the server's own first socket directory and port. |
| `postgrejs_agent.backend_address` | `host:port` instead of the socket. |
| `postgrejs_agent.monitor_url` | How the agent reads its server. Default: the server's socket, as the server's OS user, to the `postgres` database; this works where `peer` authentication maps that user to a role of the same name, as on Debian and Ubuntu. |
| `postgrejs_agent.monitor_ca_file` | Certificates to check the monitor URL's server against. |
| `postgrejs_agent.token_socket`, `postgrejs_agent.token_address` | The route for token logins; setting one turns them on. |
| `postgrejs_agent.max_tickets` | How many token logins can wait at once. Default 1024, about 240 kB of shared memory. Read only at server start. |

A server reload applies every setting except `max_tickets`. The key file, `ca_file`,
`certificate_check_interval` and `log_min_messages` are applied in place; any other change restarts
the worker five seconds later. Settings with errors change nothing and are logged.

## Sign-in without a password

Name the extension as the validator, both in `pg_hba.conf` and in `postgresql.conf`:

```
# TYPE  DATABASE  USER  ADDRESS        METHOD
local   all       all                  oauth issuer="https://gateway.example.com" scope="postgrejs" validator=postgrejs_agent delegate_ident_mapping=1
host    all       all   127.0.0.1/32   scram-sha-256
```

```
oauth_validator_libraries = 'postgrejs_agent'
postgrejs_agent.token_socket = '/var/run/postgresql'
postgrejs_agent.backend_address = '127.0.0.1:5432'
```

[Sign-in without a password](./authentication.md#1-give-token-logins-their-own-route-in-pg_hbaconf) explains the `pg_hba.conf` line.

## Logs

The worker writes to the server's log, each line starting with `postgrejs-agent:`. Errors and
warnings appear as `WARNING`, the rest as `LOG`, and debug lines when `log_min_messages` is `debug1`
or lower. The worker does not appear in `pg_stat_activity`. It registers with the gateway as
`<host>/postgresql-<pid>`, so the gateway's log names its process. Unlike the program, it serves no
metrics: watch PostgreSQL itself.
