---
sidebar_position: 5
slug: /guides/gateway/agents
---

# Agents

When a database accepts no connections from outside its network, the gateway cannot reach it.
**postgrejs-agent** solves this from the other side: it runs next to the database, opens a
connection out to the gateway, and keeps it open as a tunnel. The gateway sends each login for that
database through the tunnel, and the agent opens a connection to its server for it.

```mermaid
flowchart LR
  B["Web page"] -- "wss://" --> G["postgrejs-gateway"]
  A["postgrejs-agent"] -- "outgoing wss:// tunnel" --> G
  A --> P[("PostgreSQL")]
```

Only the agent needs to reach the gateway; nothing has to reach the database. On PostgreSQL 18
and 19 on Linux, the agent can also run [inside PostgreSQL](#agent-inside-postgresql) instead of as a
program of its own.

## Setup

### 1. Agent port

Agents connect to a port of their own, apart from the one browsers use:

```toml
[agents]
listen = "0.0.0.0:9443"
registration_keys_file = "/etc/postgrejs/agent-keys"

[agents.tls]
cert = "/etc/postgrejs/agents-cert.pem"
key = "/etc/postgrejs/agents-key.pem"
```

A gateway that serves only agents needs no `[[upstream]]`.

### 2. Registration key

An agent proves itself with a registration key, and each key may serve only the databases it names:

```bash
postgrejs-gateway agent-key shop accounting
```

This prints two things:

- **the key**, which goes to the agent, and
- **a line** to add to the gateway's registration keys file. The file holds only a hash of the key.

Use `*` instead of database names to allow every database. To revoke a key, delete its line and
reload the gateway; the agents using it are disconnected.

### 3. Agent program

```bash
PGAGENT_KEY=pgak_... postgrejs-agent --gateway wss://gateway.example.com:9443 \
  --backend-socket /var/run/postgresql --database shop --database accounting \
  --monitor-url postgres://monitor@127.0.0.1/shop
```

- `--gateway` is the gateway's agents' port. The agent checks the gateway's certificate against
  the system's certificates, or against `--ca-file`.
- The key comes from `PGAGENT_KEY` or from a file named by `--key-file`, never from a flag, which
  would show it to every user of the machine.
- `--backend-socket` is PostgreSQL's socket directory, or `--backend-address 127.0.0.1:5432` for
  TCP. On Windows the agent reaches its server over TCP only.
- `--database` names a database to serve. Repeat it, or give `*` for every database that allows
  connections.
- `--monitor-url` is a connection the agent uses to read its server: the list of databases, the
  version, whether it is a replica, and which roles can no longer log in. Any role works. It takes
  TLS as the gateway's own [monitor URLs](./configuration.md#state-database-and-monitor-urls) do,
  with `--monitor-ca-file` for the certificates to check the server's against.

The agent can also read a TOML file with `--config`; its variables start with `PGAGENT_`, and
`postgrejs-agent --print-config` shows the configuration in effect. See the
[Reference](./reference.md#postgrejs-agent).

## Login methods

Through an agent, the gateway relays a login only when the server asks for SCRAM (or, on the
[token route](./authentication.md#1-token-route-in-pg_hbaconf), `OAUTHBEARER`), so the agent never sees an
exchange that reveals the password. When the server asks for the password in cleartext or as an
MD5 hash, or for GSSAPI or SSPI, the gateway refuses the login with `28000` and logs
`method_refused`. The browser never sees the request.

Give the roles that log in through an agent a SCRAM password, and `scram-sha-256` in
`pg_hba.conf`:

```
password_encryption = scram-sha-256
```

This is the default since PostgreSQL 14. A role whose password was set as MD5 before keeps it until
the password is set again.

## Agent inside PostgreSQL

The agent can also run inside PostgreSQL, as a background worker of the
`postgrejs_agent` extension, instead of as a program of its own:

- PostgreSQL starts it with the server, restarts it five seconds after a failure, and stops it with
  the server. There is no service to install.
- [Session tickets](./authentication.md#extension-setup) need no separate module and no socket: the
  extension brings its own validator.
- It runs the same code as the `postgrejs-agent` program, and the gateway treats it the same way.

It has two costs. The extension must be in `shared_preload_libraries`, which takes a server
restart, and managed PostgreSQL services do not let you load it at all; use the program there. Run
either the extension or the program for a server, never both.

It takes the place of step 3: [install the extension](./installing.md#postgresql-extension), then
set it up as below.

### Extension settings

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
| `postgrejs_agent.key_file` | The file holding the registration key. The server's OS user must be able to read it. The key itself is never a setting: any superuser session can read a setting, and `ALTER SYSTEM` writes it to `postgresql.auto.conf`. |
| `postgrejs_agent.databases` | Comma-separated databases to serve, or `*`. |
| `postgrejs_agent.ca_file` | Certificates to check the gateway's against, as `--ca-file`. |
| `postgrejs_agent.certificate_check_interval` | How often `ca_file` is checked for changes, such as `'5min'`. Default `60s`. |
| `postgrejs_agent.backend_socket` | The server's socket. Default: the first of `unix_socket_directories`, at the server's port. |
| `postgrejs_agent.backend_address` | `host:port` instead of the socket. |
| `postgrejs_agent.monitor_url` | How the agent reads its server. Default: the server's socket, as the server's OS user, to the `postgres` database; this works where `peer` authentication maps that user to a role of the same name, as on Debian and Ubuntu. |
| `postgrejs_agent.monitor_ca_file` | Certificates to check the monitor URL's server against. |
| `postgrejs_agent.token_socket`, `postgrejs_agent.token_address` | The route for token logins; setting one turns them on. |
| `postgrejs_agent.max_tickets` | How many token logins can wait at once. Default 1024, about 240 kB of shared memory. Read only at server start. A ticket that finds the table full is dropped with a warning, and its login falls back to the password. |

A server reload applies every setting except `max_tickets`. The key file, `ca_file`,
`certificate_check_interval` and `log_min_messages` are applied in place; any other change restarts
the worker five seconds later. Settings with errors change nothing and are logged.

## Login routing

- A login goes to an agent that serves its database on a primary server. Only when no agent does,
  it goes to an [upstream](./configuration.md#multiple-databases).
- Each agent reads its server's databases every minute. After a failover, the gateway stops sending
  logins to the old primary within a minute.
- The gateway asks each agent regularly which roles can no longer log in, and ends their sessions,
  as a [monitor URL](./configuration.md#locked-and-dropped-roles) does for an upstream.
