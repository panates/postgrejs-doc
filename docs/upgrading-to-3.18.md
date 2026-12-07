---
sidebar_position: 10.5
slug: /upgrading-to-3.18
---

# Upgrading to 3.18

:::caution Not in a published release yet
3.18.0 is not on npm yet. This page describes the driver's `dev` branch.
:::

3.18.0 adds to the API and changes one thing in its types. JavaScript code and TypeScript code that
does not hit the case below keeps working unchanged.

## Event listeners are typed

`Connection`, `Pool`, `Cursor` and `PreparedStatement` now declare their events as typed event maps
(`ConnectionEvents`, `PoolEvents`, `CursorEvents`, `PreparedStatementEvents`), the way Node's
`EventEmitter<T>` takes one. `on()` and `once()` then type each listener's arguments.

Listeners typed `(...args: any[])`, listeners with no parameters and custom event names still
compile. **A listener that declares an optional argument as required no longer compiles.** Three
arguments are optional, because they are `undefined` when the socket was closed on purpose:

| Event | Argument |
|---|---|
| `Connection` `'close'` | `reason?: ConnectionLostError` |
| `Pool` `'destroy'` | `reason?: ConnectionLostError` (the second argument) |
| `Pool` `'error'` | `info?: PoolErrorInfo` (the second argument) |

Make the parameter optional, or let TypeScript infer it:

```ts
// No longer compiles
connection.on('close', (reason: ConnectionLostError) => { /* ... */ });

// Compiles
connection.on('close', (reason?: ConnectionLostError) => { /* ... */ });
connection.on('close', reason => {
  if (reason) console.warn('lost', reason.processID);
});
```

The new types are exported along with `DebugEvent` and `PoolErrorInfo`.

## New in 3.18.0

- [Reconnecting](./reliability/reconnecting.md): the `reconnect` hook and the `reconnect` event.
- `sessionEnded` on `ConnectionLostError`, `close({ logout: true })` and `gatewayTokenStore`, for
  connections through postgrejs-gateway; see [Gateway: Sessions](./gateway/sessions.md) and
  [Error Handling](./reliability/error-handling.md#a-session-the-gateway-ended).
- `accessToken`, to log in through postgrejs-gateway with an access token instead of a password;
  see [Gateway: Authentication](./gateway/authentication.md#logging-in-with-an-access-token).
- `PgDateStyle`, `CopyRow` and `CopyRowSource` are exported.
- `stringifyValueForSQL()`, `stringifyArrayForSQL()`, `debugLogger` and `DebugLogger` are deprecated.

## Fixes that change behaviour

- `pipeline()` sends the `paramTypes` each statement declares; before, the declared OIDs never reached
  the server.
- In logical replication, `Change.timestamp` is the commit time of the change's own transaction; before,
  each change carried the previous transaction's, and the first none at all.
- `LogicalReplication.close()` keeps a permanent slot and drops only a temporary slot it created. It
  used to drop exactly the permanent one.
- `CopyFromStream.waitStarted()` resolves once the copy has started; before, it never settled.
- `openLargeObject()` and `createLargeObject()` accept any `LargeObjectMode` in TypeScript;
  `openLargeObject(oid, LargeObjectMode.write)` did not compile before.
- `signal` is declared on `FunctionCallOptions`. `callFunction()` already honored it.
