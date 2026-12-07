---
sidebar_position: 1
slug: /guides/gateway
sidebar_label: Overview
---

# postgrejs-gateway

:::caution Not in a published release yet
postgrejs-gateway and postgrejs-agent ship with postgrejs 3.18.0, which is not released yet. The
binaries, the container images and the client options these pages describe are not available in
3.17.1 or earlier.
:::

## What is PostgreJS Gateway

PostgreJS Gateway (`postgrejs-gateway`) is a companion server application for postgrejs, written in
Rust. It lets postgrejs running in a web browser connect to PostgreSQL. It is a single program that
you run between your users' browsers and your PostgreSQL servers.

It is needed because a browser cannot open a TCP connection, so postgrejs in a web page cannot talk
to PostgreSQL directly. postgrejs opens a WebSocket instead, and a relay on the other end has to pass the
bytes on to the database ([Browsers & WebSocket Relays](../connecting/browsers.md)). The gateway is
that relay, built to face the internet.

It does not translate anything: the PostgreSQL protocol passes through it unchanged, so users log
in with their own PostgreSQL roles and PostgreSQL checks their passwords as it always does. What
the gateway adds is what a relay open to the public needs:

- It lets in only the web pages you name, over TLS.
- It keeps each user's connections together in a **session**, so a reconnect or a reloaded page
  can rejoin it.
- It limits connections per role and new connections per second.
- With **postgrejs-agent**, it reaches databases that accept no connections from outside.
- On PostgreSQL 18, later logins of a session can skip the password, and the first one can use an
  access token from your identity provider instead.
- It reports metrics and health checks for Prometheus and load balancers.

Nothing changes in the application's code except the `host`, which becomes the gateway's
`wss://` address.

## How it works

### A direct connection

In the simplest setup the gateway can reach the database over the network, and it opens the
connection to PostgreSQL itself.

```mermaid
flowchart LR
  subgraph users["Users' browsers"]
    B1["Web page<br/>(postgrejs)"]
    B2["Web page<br/>(postgrejs)"]
  end
  subgraph net["Your network"]
    G["postgrejs-gateway<br/>port 8443"]
    P[("PostgreSQL<br/>port 5432")]
  end
  B1 -- "wss://" --> G
  B2 -- "wss://" --> G
  G -- "TCP" --> P
```

Each arrow points from the side that opens the connection. A connection goes through these steps:

1. The page opens a WebSocket to the gateway. The gateway checks that the page's origin is on its
   list, and refuses the connection otherwise.
2. postgrejs sends its first message, which names the role and the database. The gateway picks the
   PostgreSQL server for that database and connects to it.
3. PostgreSQL asks for the password, and the exchange passes through the gateway unchanged. If the
   login fails, the gateway closes the connection. See [Authentication](./authentication.md).
4. After a successful login the gateway opens a session for the user and gives postgrejs a token.
   postgrejs keeps the token, and its later connections, such as the other connections of a pool
   or a reconnect, present it and join the same session. Each of them still logs in to
   PostgreSQL.
5. From then on the gateway passes queries and results both ways until either side closes the
   connection.

### Through an agent

When the database is in a private network that accepts no connections from outside, the gateway
cannot connect to it. **postgrejs-agent** turns the direction around: it runs inside that network,
next to the database, opens a connection out to the gateway and keeps it open as a tunnel. Logins
come in through that tunnel, and the agent passes them on to PostgreSQL, so the private network
needs no port open to the outside.

```mermaid
flowchart LR
  subgraph users["Users' browsers"]
    B1["Web page<br/>(postgrejs)"]
    B2["Web page<br/>(postgrejs)"]
  end
  subgraph pub["Public network"]
    G["postgrejs-gateway<br/>pages: 8443<br/>agents: 9443"]
  end
  subgraph priv["Private network, no incoming connections"]
    A["postgrejs-agent"]
    P[("PostgreSQL<br/>port 5432")]
  end
  B1 -- "wss://" --> G
  B2 -- "wss://" --> G
  G <-- "tunnel<br/>(agent connects out)" --- A
  A -- "socket or TCP" --> P
```

The steps are the same as above, except for the second one:

- The agent connects to the gateway's agents' port when it starts, proves itself with a
  registration key, and tells the gateway which databases it serves.
- When a login names one of those databases, the gateway sends it through the tunnel. The agent
  opens a connection to its PostgreSQL server for it, over the server's socket or TCP.
- The password exchange, the session and the queries then pass through the tunnel just as they
  would over a direct connection.

One gateway can serve both kinds of databases: those it reaches directly and those behind agents.
The agent can also run [inside PostgreSQL](./agent-extension.md) instead of as a program of its
own.

## Where to go next

| You want to | Read |
|---|---|
| Try it with one database | [Quick start](./quick-start.md) |
| Install the binaries, the systemd services or the container images | [Installing](./installing.md) |
| Serve several databases, reload settings, use a load balancer, set limits | [Configuration](./configuration.md) |
| Keep users signed in across reloads, sign them out, end sessions | [Sessions](./sessions.md) |
| Reach a database that accepts no connections from outside | [Agents](./agents.md) |
| Understand how users log in, or let later logins skip the password on PostgreSQL 18 | [Authentication](./authentication.md) |
| Run the agent inside PostgreSQL, with no service of its own | [Agent inside PostgreSQL](./agent-extension.md) |
| Watch it with logs, Prometheus and health checks | [Monitoring](./monitoring.md) |
| Open it to the internet safely | [Security](./security.md) |
| Look up a flag, an environment variable or a file setting | [Reference](./reference.md) |
