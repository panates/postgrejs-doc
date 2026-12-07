---
sidebar_position: 4
slug: /guides/gateway/sessions
---

# Sessions

:::caution Not in a published release yet
Sessions, `gatewayTokenStore` and `close({ logout: true })` come with postgrejs 3.18.0, which is
not released yet.
:::

When a user logs in through the gateway, the gateway opens a **session** for them and gives postgrejs
a **token** for it. Every later connection that presents the token joins the same session: the
other connections of a `Pool`, a [reconnect](../reliability/reconnecting.md), and, if you keep the
token, a reloaded page. postgrejs handles the token by itself; the application does not see it.

Joining a session does not skip PostgreSQL's login: each connection still answers the server's
password request, unless the database is set up for
[sign-in without a password](./authentication.md#sign-in-without-a-password).

## In the application

### Connections and pools

A `Connection` keeps its token in memory. A `Pool` keeps one token for all of its connections, so
they share one session. If the session has ended in the meantime, the connection drops the token
and logs in again without it.

### Staying signed in across a page reload

A reloaded page starts with no token and opens a new session. To keep the session, store the
token somewhere that outlives the page with `gatewayTokenStore`:

```ts
const db = new Connection({
  host: 'wss://gateway.example.com',
  user: 'alice',
  password,
  gatewayTokenStore: {
    get: () => sessionStorage.getItem('pg-token') ?? undefined,
    set: token =>
      token
        ? sessionStorage.setItem('pg-token', token)
        : sessionStorage.removeItem('pg-token'),
  },
});
```

Any script running in the page can then read the token, including an injected one. Whether that is
acceptable is your application's decision. Use one store for one role and one database.

### Signing out

`close({ logout: true })` on a `Connection` or a `Pool` ends the session on the gateway and forgets
the token:

```ts
await db.close({ logout: true });
```

The other connections of the same session then close with a `ConnectionLostError` whose
`sessionEnded` is `true`. That is the sign to show the login screen again; see
[Error Handling](../reliability/error-handling.md#a-session-the-gateway-ended). A connection whose
session has ended does not reconnect.

## On the gateway

### How long sessions last

| Setting | Default | Meaning |
|---|---|---|
| `--session-idle` | `30m` | A session ends this long after its last connection closed. |
| `--session-lifetime` | `12h` | A session ends this long after its login, connections open or not. |
| `--token-lifetime` | `10m` | How long one token is accepted. |
| `--token-renewal` | `6m` | How often an open connection receives a fresh token. Shorter than the token lifetime. |

Durations take `s`, `m` or `h`. In the configuration file they go under `[sessions]` as `idle`,
`lifetime`, `token_lifetime` and `token_renewal`.

### Running several gateways

By default a gateway keeps sessions in its own memory and says so when it starts. Then run only one
instance: another one would not know its sessions, and a restart ends them all.

To run several gateways, for example behind a load balancer, give them a shared **state
database** with `--state-url`:

```toml
[state]
url_file = "/run/secrets/gateway-state-url"
```

- Use a database of its own, never the one the gateway relays to. It may live on the same server.
- The gateway creates its tables there when it starts.
- A token from one gateway then works on every other.
- The connection takes TLS from the URL's `sslmode`; see
  [TLS to the state database](#tls-to-the-state-database).

### Ending sessions

With a state database, ending a user's sessions is one SQL statement. It closes every connection of
those sessions on every gateway:

```sql
delete from gateway.sessions where role = 'alice';
```

Changing a role's password does not end its sessions. If you change a password and want the old
sessions gone, delete them as above.

### Locked and dropped roles

A role locked in PostgreSQL (`NOLOGIN`, past its `VALID UNTIL`, or dropped) keeps its open
connections unless the gateway is told to watch for it. Give it a **monitor URL**, a connection to
the database it relays to as any role:

```toml
[[upstream]]
address = "10.0.0.5:5432"
monitor_url_file = "/run/secrets/monitor-url"
```

The gateway then checks the roles every minute (`--monitor-interval`) and ends the sessions of
roles that can no longer log in. Any role works, since every role can read `pg_roles`. With several
upstreams, give each its own `monitor_url`. Databases behind an [agent](./agents.md) need none: the
agent checks for the gateway.

### TLS to the state database

The connections to the state database and to monitor URLs follow the URL's `sslmode`:

- `disable` never uses TLS.
- `prefer`, the default, uses TLS when the server offers it, and checks the server's certificate
  only when you give a CA file (`--state-ca-file`, `--monitor-ca-file`).
- `require` always uses TLS and always checks the certificate and the host name, against the
  system's certificates or the CA file.

Use `sslmode=require` for any URL that crosses a network you do not control. Over TLS, a SCRAM
login is also bound to the server's certificate when the server supports it;
`channel_binding=require` makes the login fail otherwise, and `channel_binding=disable` is needed
when a TLS proxy sits between the gateway and PostgreSQL.
