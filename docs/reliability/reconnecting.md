---
sidebar_position: 2.5
slug: /guides/reconnecting
---

# Reconnecting

:::info Since 3.18.0
The `reconnect` hook and the `reconnect` event are new in 3.18.0. In 3.17.1 and earlier a lost
`Connection` stays closed.
:::

A `Connection` whose socket closes on its own (the backend was terminated, a failover, a network
fault) stays closed unless its configuration has a `reconnect` hook. The hook decides whether the
connection opens again and when. It works the same over TCP and through a
[WebSocket relay or postgrejs-gateway](../connecting/browsers.md).

```ts
import { Connection } from 'postgrejs';

const connection = new Connection({
  host: 'db.example.com',
  user: 'app',
  password,
  reconnect: ({ attempt, inTransaction }) =>
    inTransaction || attempt > 5 ? false : attempt * 1000,
});

connection.on('reconnect', ({ attempt }) => {
  console.log(`connection back after ${attempt} attempt(s)`);
});
```

## The hook

The hook is called with a `ReconnectContext` and returns the delay in milliseconds before the next
try, or `false` to leave the connection closed. It may return a promise of either.

| Field | Type | Meaning |
|---|---|---|
| `attempt` | `number` | 1 for the first try after the loss, then one more for each failed try. |
| `error` | `Error` | On the first attempt the [`ConnectionLostError`](../reference/classes/ConnectionLostError.md); after that, the error the last try failed with. |
| `inTransaction` | `boolean` | Whether a transaction was open when the connection was lost. |

- A failed try calls the hook again, with `attempt` one higher.
- A hook that throws leaves the connection closed, the same as returning `false`.
- It runs after the loss has been reported on `'error'` and `'close'`.
- It is not called after a `close()` you made, for a `connect()` that failed, or when
  postgrejs-gateway ended the session (`sessionEnded` on the `ConnectionLostError`, see
  [Error Handling](./error-handling.md#a-session-the-gateway-ended)).
- `close()` stops a reconnect that is under way, including the wait before a try.

## What the new connection is

The reconnected connection is a new PostgreSQL session:

- The queries that were running when the connection dropped have already failed with the
  `ConnectionLostError`. postgrejs never sends them again.
- An open transaction is gone, and its work with it. `inTransaction` tells the hook so, and returning
  `false` for it, as in the example above, leaves the application to decide what to do.
- Temporary tables, prepared statements, cursors and `SET` values are gone. Calling `close()` on a
  prepared statement or a cursor from before the loss does no harm.
- `listen()` subscriptions are sent again before `reconnect` is emitted; the callbacks stay
  registered across the loss.

Once the connection is ready, it emits `reconnect` with `{ attempt }`, the attempt that succeeded.

## Pools

Connections a `Pool` hands out do not use the hook: the pool replaces a connection it lost. The
pool's own `listen()` connection does use it, and without a hook it tries again every 500 ms. The
pool emits `reconnect` when that connection is back.

## See also

- [Error Handling: Lost Connections](./error-handling.md#lost-connections)
- [Notifications](../realtime/notifications.md)
- [Browsers & WebSocket Relays](../connecting/browsers.md)
