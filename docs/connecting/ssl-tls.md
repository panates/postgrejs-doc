---
sidebar_position: 6
slug: /guides/ssl-tls
---

# SSL/TLS & Authentication

## Enabling SSL

Set `ssl` to a standard Node.js `tls.ConnectionOptions` object. Any option `tls.connect()` accepts works here — certificates, `rejectUnauthorized`, SNI overrides, and so on:

```ts
import { readFileSync } from 'fs';
import { Connection } from 'postgrejs';

const connection = new Connection({
  host: 'db.example.com',
  user: 'app',
  password: 'secret',
  database: 'app_db',
  ssl: {
    ca: readFileSync('/path/to/server-ca.pem'),
    rejectUnauthorized: true,
  },
});

await connection.connect();
```

:::note On Cloudflare Workers
Workerd can't be told which certificate to trust, so `ca`, `cert` and `rejectUnauthorized` are ignored there, and `sslNegotiation: 'direct'` and `channelBinding: 'require'` are refused. See [Cloudflare Workers](./cloudflare-workers.md#tls).
:::

Set `requireSSL: true` to fail the connection outright if the server refuses TLS, instead of silently falling back to a plaintext session.

If the server, or a proxy in front of it, closes the connection instead of answering the TLS request, `connect()` rejects at once with `Server closed the connection instead of negotiating SSL`, or tries the next host if there is one. Before 3.18.3 it kept waiting.

## `sslNegotiation`

Controls how the TLS handshake is started:

| Value | Description |
| :--- | :--- |
| `'postgres'` (default) | Sends an `SSLRequest` first and waits for the server's yes/no before starting TLS — works against any Postgres version. |
| `'direct'` | Begins the TLS handshake immediately, advertising the `postgresql` protocol over ALPN so the server knows what's being spoken. Saves a round trip and avoids a plaintext preamble a middlebox could read or strip. Requires **PostgreSQL 17+** and `ssl` to be set — an older server just closes the connection. |

```ts
const connection = new Connection({
  host: 'db.example.com',
  ssl: { ca: caCert },
  sslNegotiation: 'direct', // PostgreSQL 17+ only
});
```

## Authentication methods

postgrejs supports every password-based authentication method PostgreSQL offers: cleartext password, MD5, and SASL/SCRAM-SHA-256 (including the channel-bound `SCRAM-SHA-256-PLUS` variant). The right method is negotiated automatically based on what the server requests — nothing to configure beyond `user`/`password`.

Since 3.17.0 SCRAM is computed with WebCrypto (`crypto.subtle`) on every runtime, Node included; MD5 still uses `node:crypto` on Node.

Through a [WebSocket relay](./browsers.md) none of the TLS options on this page apply: `ssl`, `requireSSL` and `sslNegotiation: 'direct'` are refused with a relay address, and SCRAM runs without channel binding. Use a `wss://` address instead.

## Channel binding

`channelBinding` controls whether SCRAM authentication binds itself to the TLS channel:

| Value | Description |
| :--- | :--- |
| `'prefer'` (default) | Uses channel binding (`SCRAM-SHA-256-PLUS`) when the server offers it, plain `SCRAM-SHA-256` otherwise. |
| `'require'` | Refuses to authenticate unless channel binding is available. |
| `'disable'` | Never negotiates channel binding. |

```ts
const connection = new Connection({
  host: 'db.example.com',
  ssl: { ca: caCert },
  channelBinding: 'require',
});
```

Channel binding mixes a hash of the server's TLS certificate into the SCRAM proof. This protects the login when a middlebox terminates TLS in front of Postgres (an intercepting proxy, a misconfigured load balancer). Such a proxy necessarily presents a different certificate to the client than the one the real server used, so a channel-bound proof computed against it fails. The interception is revealed instead of the client silently authenticating through it. It matters most when the certificate itself isn't strictly verified, which is the common case with a self-signed certificate or a permissive `ssl` config.

## See also

- [Single Connection](./single-connection.md)
- [Connection Strings](./connection-strings.md)
