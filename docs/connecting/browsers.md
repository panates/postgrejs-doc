---
sidebar_position: 8
slug: /guides/browsers
---

# Browsers & WebSocket Relays

A browser cannot open a TCP socket, so postgrejs reaches PostgreSQL from one through a WebSocket
relay: a small server that accepts a WebSocket and copies its bytes to and from a TCP connection to
the database. The client speaks the ordinary wire protocol over it. Nothing changes on the database
side, and no extension is needed.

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

## A relay address is a host

A `host` that starts with `ws://` or `wss://` is a relay's address, the way a `host` that starts
with `/` is a Unix socket directory. There is no separate WebSocket option. `port` is not used: the
relay decides which server the bytes go to.

The address works everywhere a host does:

- the `host` field, as above;
- [`PGHOST`](./environment-variables.md);
- a bare string, `new Connection('wss://relay.example.com/postgres')`;
- the `host` parameter of a [connection string](./connection-strings.md),
  `postgres://alice@localhost/app?host=wss://relay.example.com/postgres`;
- a [list of hosts](./multi-host.md), beside ordinary ones.

A relay address works the same on any runtime with a global `WebSocket`, not only in a browser. CI
runs the WebSocket tests on Node and Bun.

## Installing

`npm install postgrejs` and import it as usual. The package's `exports` carries these conditions,
in this order:

```json
".": {
  "types": "./index.d.ts",
  "workerd": "./index.js",
  "browser": "./browser/index.js",
  "default": "./index.js"
}
```

A bundler building for the browser picks `browser/index.js`: a single ES module in which every Node
module the driver uses is replaced by a browser stand-in (a `Buffer` and stream polyfill, MD5 in
plain JavaScript, and so on). Nothing needs configuring and nothing else needs installing. The
bundle is 383 kB minified, 114 kB gzipped. Class names are kept, so `Connection` and
`DatabaseError` still show under their own names in a browser console.

Cloudflare's bundler asks for `browser` as well as `workerd`. `workerd` comes first, so a Worker
still gets the build with TCP sockets (see [Cloudflare Workers](./cloudflare-workers.md)); a test in
the driver's suite pins which file each runtime resolves to.

## What the relay has to do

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

## Security

**A relay reachable from the internet makes the database reachable from the internet.** Anyone who
can open the WebSocket can try to log in. PostgreSQL's own authentication still applies to every
connection, but the server is now exposed to whoever finds the address.

**Credentials in a browser belong to whoever runs the browser.** A password compiled into a page is
visible to every visitor. A browser connection fits when each user signs in with their own
PostgreSQL role and the database's grants and row-level security decide what they may see. It does
not fit a shared application role; keep those queries on a server.

**Encryption is the WebSocket's.** Use a `wss://` address. TLS between the client and PostgreSQL is
not negotiated over the relay, so [`ssl`, `requireSSL` and `sslNegotiation: 'direct'`](./ssl-tls.md)
are refused with a relay address, and SCRAM runs without channel binding. The leg from the relay to
the database is the relay's to protect.

## Authentication

SCRAM runs on WebCrypto (`crypto.subtle`), which browsers offer only in a secure context: a page
served over `https:`, or from `localhost`. MD5 uses the JavaScript implementation the browser build
carries, since WebCrypto has no MD5. CI checks both: the browser build logs in through a relay with
each method against PostgreSQL 12, 16 and 18.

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

## What is not available

- **TLS options** (`ssl`, `requireSSL`, `sslNegotiation`): refused, see [Security](#security).
- **Unix domain sockets**: a browser has no filesystem to put one on.
- **An ordinary host** in the browser build: a TCP connection is refused with an error that says to
  use a `ws://` or `wss://` address.

## Tracing

[`postgrejs-otel`](../observability/opentelemetry.md) names a relay by its own host name and port in
`server.address` and `server.port`, never by the whole URL, whose path and query can carry a token.
`datadogDbmTags()` puts the same host name in its comment.
