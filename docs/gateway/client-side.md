---
sidebar_position: 6
slug: /guides/gateway/client-side
---

# Client side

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
[session tickets](./authentication.md#session-tickets).

How long a session lasts and how it ends on the gateway is set in
[Configuration](./configuration.md#sessions).

## Connections and pools

A `Connection` keeps its token in memory. A `Pool` keeps one token for all of its connections, so
they share one session. If the session has ended in the meantime, the connection drops the token
and logs in again without it.

## Page reloads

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

## Logout

`close({ logout: true })` on a `Connection` or a `Pool` ends the session on the gateway and forgets
the token:

```ts
await db.close({ logout: true });
```

The other connections of the same session then close with a `ConnectionLostError` whose
`sessionEnded` is `true`. That is the sign to show the login screen again; see
[Error Handling](../reliability/error-handling.md#a-session-the-gateway-ended). A connection whose
session has ended does not reconnect.
