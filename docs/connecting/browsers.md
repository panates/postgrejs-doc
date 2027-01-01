---
sidebar_position: 8
slug: /guides/browsers
---

# Browsers & WebSocket Relays

With postgrejs, your web app can query PostgreSQL from the browser. The code is the same as on
Node.js: open a connection, run a query, read the rows.

You don't have to build a backend API for every query. Each user can log in with their own database
account, and PostgreSQL decides what they are allowed to see.

The one extra piece is a small WebSocket relay in front of the database; the
[example below](#running-a-relay) is under twenty lines. Nothing changes in the database itself.

:::info Since 3.17.0
The browser build and `ws://`/`wss://` hosts are in postgrejs **3.17.0** and later.
:::

```ts
import { Connection } from 'postgrejs';

const db = new Connection({
  host: 'wss://relay.example.com/postgres',
  user: 'alice',
  password: '...',
  database: 'app',
});
await db.connect();
const r = await db.query('select now() as t', { objectRows: true });
await db.close();
```

## Pointing postgrejs at the relay

Give the relay's `ws://` or `wss://` address as the `host`, as above. There is no separate WebSocket
option, and `port` is not used, since the relay decides which server it connects to.

The address works everywhere a host does:

- the `host` field, as above;
- [`PGHOST`](./environment-variables.md);
- a bare string, `new Connection('wss://relay.example.com/postgres')`;
- the `host` parameter of a [connection string](./connection-strings.md),
  `postgres://alice@localhost/app?host=wss://relay.example.com/postgres`;
- a [list of hosts](./multi-host.md), beside ordinary ones.

The same address works on any runtime with a global `WebSocket`, not only in a browser; CI runs the
WebSocket tests on Node and Bun.

## Installing

`npm install postgrejs` and import it as usual; there is nothing to configure. It adds 114 kB gzipped to the page (383 kB
minified), and class names are kept, so `Connection` and `DatabaseError` show under their own names
in the browser console.

## Running a relay

A relay is a small server that accepts a WebSocket and copies its bytes to and from a TCP connection
to PostgreSQL. Whatever you run as one has to:

- Accept a WebSocket and open one TCP connection to PostgreSQL for it.
- Copy bytes both ways unchanged, and send them to the browser as **binary** frames. The client
  treats a text frame as a broken relay and closes the connection.
- When the WebSocket closes, send what is still queued for the database before closing the TCP side.
  A cancel request is one frame followed at once by a close, and it often arrives while the TCP
  connection is still being opened; a relay that drops queued bytes loses it.
- Pick the target itself. Never take the database address from the client.

[Cancelling a query](../reliability/cancellation.md) opens a second, short-lived WebSocket to the
same address, just as it opens a second TCP connection on Node.

The driver's tests use this relay, on Node with the [`ws`](https://github.com/websockets/ws) package:

```ts
import net from 'node:net';
import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ port: 8080 });
wss.on('connection', ws => {
  const tcp = net.connect(5432, '127.0.0.1');
  tcp.on('data', chunk => ws.send(chunk));
  ws.on('message', data => tcp.write(data as Buffer));
  const close = () => {
    tcp.destroy();
    ws.close();
  };
  tcp.on('close', close);
  tcp.on('error', close);
  ws.on('close', () => tcp.end()); // end(), not destroy(): see above
});
```

No other relay has been tested.

## postgrejs-gateway

[postgrejs-gateway](../gateway/index.md) is a relay built for the internet, from the postgrejs
project. Besides relaying, it checks the page's origin, keeps a session that the page's later
connections join, limits connections, and reaches databases in a private network through an agent.
It is versioned apart from postgrejs, from 1.0.0 on. Joining its sessions and logging in with an access token take postgrejs 3.18.0 or later.

## Security

**A relay reachable from the internet makes the database reachable from the internet.** Anyone who
can open the WebSocket can try to log in. PostgreSQL's own authentication still applies to every
connection, but the server is now exposed to whoever finds the address. With postgrejs-gateway, see
its [Security](../gateway/security.md) page.

**Credentials in a browser belong to whoever runs the browser.** A password compiled into a page is
visible to every visitor. A browser connection fits when each user logs in with their own
PostgreSQL role and the database's grants and row-level security decide what they may see. It does
not fit a shared application role; keep those queries on a server. With postgrejs-gateway, an
application that already signs its users in can give the page an
[access token](../gateway/authentication.md#access-tokens) instead of a password.

**Encrypt with `wss://`.** A `wss://` address encrypts everything between the browser and the relay,
with the same TLS that protects an `https:` page. PostgreSQL's own TLS settings are not used over a
relay, so [`ssl`, `requireSSL` and `sslNegotiation: 'direct'`](./ssl-tls.md) are refused with a
relay address, and SCRAM runs without channel binding. The leg from the relay to the database is the
relay's to protect.

## Authentication

SCRAM runs on WebCrypto (`crypto.subtle`), which browsers offer only in a secure context: a page
served over `https:`, or from `localhost`. MD5 uses the JavaScript implementation the browser build
carries, since WebCrypto has no MD5. CI checks both: the browser build logs in through a relay with
each method against PostgreSQL 12, 16, 18 and 19. Through a postgrejs-gateway agent, only SCRAM works:
see [Login methods](../gateway/agents.md#login-methods).

## What has been checked

The minified browser build, loaded as a page in Chrome 156 and connected through the relay above to
PostgreSQL 18:

- connecting, and closing again
- binary parameters and results: `int4`, `numeric`, `bytea`, `timestamptz`, `int4[]`
- a [cursor](../querying/cursors.md) fetched in batches
- a server error, then the connection used again
- cancelling a running query (SQLSTATE `57014`)
- a [`Pool`](./pooling.md) running queries in parallel
- a connection to an ordinary host refused, with a message that says to use a `wss://` one

On every push, CI also runs the full set of WebSocket tests on Node and Bun through the same kind of
relay: the extended protocol, prepared statements, cursors, `LISTEN`/`NOTIFY`, cancelling and
pooling. It builds the browser bundle, checks that it imports nothing, and connects with it.

## Differences from Node.js

- **Encryption comes from the address.** Use `wss://` and the connection is encrypted; there are no
  `ssl` options to set (see [Security](#security)).
- **The host is always a relay.** In the browser build, a plain host name or a Unix socket path is
  refused with an error that says to use a `ws://` or `wss://` address.

## Tracing

[`postgrejs-otel`](../observability/opentelemetry.md) names a relay by its own host name and port in
`server.address` and `server.port`, never by the whole URL, whose path and query can carry a token.
`datadogDbmTags()` puts the same host name in its comment.
