---
sidebar_position: 5
slug: /guides/gateway/agents
---

# Agents

:::caution Not in a published release yet
postgrejs-agent ships with postgrejs 3.18.0, which is not released yet.
:::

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

Only the agent needs to reach the gateway; nothing has to reach the database. On PostgreSQL 18 on
Linux, the agent can also run [inside PostgreSQL](./agent-extension.md) instead of as a program of
its own.

## 1. Open a port for agents on the gateway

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

## 2. Create a registration key

An agent proves itself with a registration key, and each key may serve only the databases it names:

```bash
postgrejs-gateway agent-key shop accounting
```

This prints two things:

- **the key**, which goes to the agent, and
- **a line** to add to the gateway's registration keys file. The file holds only a hash of the key.

Use `*` instead of database names to allow every database. To revoke a key, delete its line and
reload the gateway; the agents using it are disconnected.

## 3. Run the agent next to the database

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
  version, whether it is a replica, and which roles can no longer log in. Any role works.

The agent can also read a TOML file with `--config`; its variables start with `PGAGENT_`. See the
[Reference](./reference.md#postgrejs-agent).

## How logins are routed

- A login goes to an agent that serves its database on a primary server. Only when no agent does,
  it goes to an [upstream](./configuration.md#several-databases).
- Each agent reads its server's databases every minute. After a failover, the gateway stops sending
  logins to the old primary within a minute.
- The gateway asks each agent regularly which roles can no longer log in, and ends their sessions,
  as a [monitor URL](./sessions.md#locked-and-dropped-roles) does for an upstream.

## Several gateways

With several gateways sharing a [state database](./sessions.md#running-several-gateways), an agent
keeps a tunnel to each of them:

- Give each gateway the address agents can reach it at directly, with
  `--agents-advertise 10.0.1.7:9443`.
- Point the agent at one name, for example a load balancer, with `--gateway`. The agent learns the
  other gateways from the first one and connects to each directly.
- Every gateway must present a certificate for that one name.
- A gateway that is shutting down tells its agents first and sends them no new logins.
