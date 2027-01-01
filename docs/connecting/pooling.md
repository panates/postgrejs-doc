---
sidebar_position: 4
slug: /guides/pooling
---

# Connection Pooling

A [`Pool`](../reference/classes/Pool.md) manages a set of physical [`Connection`](./single-connection.md)s to a single server and
hands them out on demand, so an application does not pay the cost of a fresh TCP handshake and authentication round
trip for every query.

## Creating a Pool

Like `Connection`, a `Pool` accepts either a configuration object or a connection string:

```ts
import { Pool } from 'postgrejs';

const pool = new Pool({
  host: 'localhost',
  database: 'my_db',
  user: 'postgres',
  password: 'secret',
  max: 10,
});
```

The pool does not open any sockets until the first connection is needed — either an explicit `acquire()`, a direct
`query()`/`execute()` call, or `pool.start()` to warm it up ahead of time.

## Pool Properties

A `Pool` exposes its current state through a few read-only getters, useful for health checks, metrics, or
deciding whether it's safe to shut down:

| Property              | Type                                                   | Description                                                    |
| :--------------------- | :------------------------------------------------------ | :--------------------------------------------------------------- |
| `config`               | [PoolConfiguration](../reference/interfaces/PoolConfiguration.md) | The configuration the pool was created with.               |
| `acquiredConnections`  | `number`                                                 | How many connections are currently checked out (in use).        |
| `idleConnections`      | `number`                                                 | How many connections are open but sitting unused, ready to be handed out. |
| `totalConnections`     | `number`                                                 | `acquiredConnections + idleConnections` — every connection the pool currently holds open. |
| `pendingAcquires`      | `number`                                                 | How many callers are waiting for a connection to be free. A caller that gave up after `acquireTimeoutMillis` drops out of the count. Since 3.15.0. |

```ts
console.log(`${pool.acquiredConnections}/${pool.totalConnections} connections in use`);
```

`totalConnections` can momentarily exceed `max` while the pool is replacing a destroyed connection; it settles
back down once the replacement completes or the old one finishes closing.

## What a Pool Can Do

Besides `acquire()`/`release()` and the `query()`/`execute()` convenience methods below, a `Pool` mirrors most
of what a single [`Connection`](./single-connection.md) can do, transparently acquiring and releasing a
connection around each call:

- **`start()`** — opens the minimum number of connections (`min`) up front. Optional; the pool starts itself
  lazily on the first `acquire()`/`query()`/`execute()` otherwise. A pool that was closed needs it (see
  [Closing the Pool](#closing-the-pool)).
- **`query()` / `execute()`** — run a one-off statement (see below).
- **`transaction(fn, options?)`** — runs several statements in one transaction on one connection. See
  [Scoped Transactions](../transactions/transactions-and-savepoints.md#scoped-transactions-transactionfn).
- **`prepare(sql, options?)`** — acquires a connection and creates a [`PreparedStatement`](../reference/classes/PreparedStatement.md)
  on it; the connection stays checked out until `statement.close()` is called. See [Prepared Statements](../querying/prepared-statements.md).
- **`listen()` / `unListen()` / `unListenAll()`** — subscribe to `NOTIFY` channels. The pool keeps one dedicated
  connection open for all of its listened channels and reconnects it automatically if it drops, so
  subscriptions survive independently of any `acquire()`/`release()` cycle. See [Notifications](../realtime/notifications.md).
- **`close(terminateWait?)`** — shuts the whole pool down (see [Closing the Pool](#closing-the-pool) below).

## acquire()/release() vs. query()/execute()

A `Connection` can be checked out explicitly and returned when done:

```ts
const connection = await pool.acquire();
try {
  const result = await connection.query('select 1');
  console.log(result.rows);
} finally {
  await connection.close(); // returns the connection to the pool
}
```

Use this form when several statements must run on the *same* session, such as around an advisory lock. For a
transaction, `pool.transaction()` does the acquiring and releasing for you.

For a single one-off statement, `Pool` also offers `query()` and `execute()` directly, which acquire a connection,
run the statement, and release it back automatically:

```ts
const result = await pool.query('select * from users where id = $1', {
  params: [1],
});
```

```ts
const result = await pool.execute('select 1; select 2;');
```

These behave like `Connection.query()`/`Connection.execute()` (see [Simple Query](../querying/simple-query.md) and
[Extended Query](../querying/extended-query.md)) but never leave a connection acquired after the call resolves or
rejects. The one exception is `query()` with `cursor: true`: the connection goes back when the cursor closes.

### Transactions need `pool.transaction()`

Each `query()`/`execute()` call stands alone, so a transaction cannot span several of them. If a call leaves a
transaction open, the pool rolls it back before the connection is used again. This happens after a `BEGIN` without
a `COMMIT`, and after a statement run with `autoCommit: false`, whether the option is set on the call or in the
pool's configuration:

```ts
// Does not work, even with max: 1
await pool.execute('begin'); // rolled back as soon as the call ends
await pool.query('update stock set n = n - 1 where sku = $1', { params: [sku] }); // commits on its own
await pool.execute('commit'); // no transaction to commit
```

Run the statements through `pool.transaction()` instead. It commits when the function returns and rolls back when
it throws:

```ts
await pool.transaction(async tx => {
  await tx.query('insert into orders (sku) values ($1)', { params: [sku] });
  await tx.query('update stock set n = n - 1 where sku = $1', { params: [sku] });
});
```

The same rollback applies when a cursor from `pool.query()` or a statement from `pool.prepare()` closes, and to
[pipelined](#pipelining) queries. If the server does not answer the rollback within a second, the pool closes the
connection instead of using it again. A connection you took with `acquire()` is yours to manage; see
[Returning a connection](#returning-a-connection).

:::caution Before 3.18.2
Before 3.18.2 the pool did not roll back. The connection went back with its transaction open, and the next
caller's writes on it joined that transaction: they reported success, but were lost unless something committed it.
With `max: 1`, `begin` and `commit` in separate calls happened to work. Code that relied on that must move to
`pool.transaction()`.
:::

## Pool Sizing

`Pool` is built on top of [lightning-pool](https://www.npmjs.com/package/lightning-pool) and exposes its sizing
knobs directly: `min`, `max`, `minIdle`, `idleTimeoutMillis`, `acquireTimeoutMillis`, `acquireMaxRetries`,
`acquireRetryWait`, `maxQueue`, `maxUses`, and `validation`. `max` defaults to `10`.

`maxUses` (since 3.16.0) retires a connection after it has been handed out that many times: `release()`
closes it instead of returning it to the idle list. `0`, the default, means no limit. It is `pg-pool`'s option of
the same name and behaves the same way. `maxUses: 1` makes every acquire open a fresh connection, which is what a
platform that forbids sharing a connection between requests needs (see
[Cloudflare Workers](./cloudflare-workers.md#other-differences-worth-knowing)).

See [PoolConfiguration](../reference/interfaces/PoolConfiguration.md) for the full list and defaults. See
[Pool Properties](#pool-properties) above for the runtime counters that reflect these settings in practice.

## Pipelining

By default, a query dispatched through `Pool.query()`/`Pool.execute()` holds its connection exclusively until it
resolves — `max` is a ceiling on concurrent queries as well as on connections.

Pipelining relaxes that: PostgreSQL correlates each response to its request by order, so several statements can be
in flight on the same physical connection at once, each still getting its own error boundary via its own `Sync`.
Opting in per call lets a burst of queries fan out without being serialized behind the pool's connection count:

```ts
// Without pipelining: capped at `max` concurrent queries
const results = await Promise.all(
  ids.map(id => pool.query('select * from users where id = $1', { params: [id] })),
);

// With pipelining: multiple queries share connections, in flight at once
const results = await Promise.all(
  ids.map(id =>
    pool.query('select * from users where id = $1', {
      params: [id],
      pipeline: true,
    }),
  ),
);
```

Pipelining is opt-in per call (`{ pipeline: true }` on `query()`/`execute()`) and only applies to `Pool`'s own
convenience methods — a connection obtained via `acquire()` is never shared, so transactions, cursors, and prepared
statements are unaffected. It is also silently skipped for statements that start a transaction or a `COPY`, and for
any call that passes `autoCommit: false` or an abort `signal`.

Two pool options govern how far pipelining can fan out:

| Key                     | Type     | Default            | Description                                                                 |
| :---------------------- | :------- | :------------------ | :---------------------------------------------------------------------------- |
| `pipelineMaxQueries`    | `number` | `100`               | How many one-shot queries may share a single pooled connection at once.       |
| `pipelineMaxConnections`| `number` | the pool's own `max`| How many pooled connections the pipelined path may borrow at once.            |

Setting `pipelineMaxQueries` to `1` restores the older, non-pipelined behavior even when `pipeline: true` is passed.

`pipeline` lives on `QueryOptions`/`ScriptExecuteOptions` now, so it's also a call-level (or
connection-level) option on a bare `Connection` — where it means the opposite of what it means on
`Pool`. A `Connection`'s concurrent `query()` calls have always pipelined on their own wire (that's
what gives a burst on one connection roughly a 6x speedup over running it sequentially); `pipeline:
false` there is the opt-*out*, claiming the wire so a statement waits for the connection to go idle
and everything queued behind it waits too.

Pipelined statements on one connection run in the order they were submitted, so a statement that
depends on an earlier one doesn't need `pipeline: false` to say so. What it's for is a statement that
needs the connection to itself for longer than the wire — session state another caller would see, or
a result you have to read before you can decide what to send next:

```ts
// Waits for the connection to go idle; everything submitted after it waits for it
await connection.query('select * from widgets', { pipeline: false });
```

Statements on different pooled connections have no order between them at all.

:::note Since 3.14.1
Before 3.14.1 a statement that had to wait for its `Parse` round trip could be overtaken by a later
one whose statement was already cached, so two updates to one row could land in the opposite order —
and only on a connection whose history happened to make one cached and the other not. If you rely on
submission order, use 3.14.1 or later.
:::

## Reference Counting

Each physical connection tracks how many operations are currently running on it (queries, copy streams, prepared
statement calls, and so on). Graceful shutdown is built on this internal count: both
[`Connection.close(terminateWait)`](./single-connection.md#graceful-shutdown) and `Pool.close(terminateWait)` poll it to
decide whether a connection is still busy. It is unrelated to how many callers currently hold the connection
checked out from the pool.

## Returning a Connection

`pool.acquire()` hands out a `Connection` wrapping one pooled physical connection, and `connection.close()` returns it.
It detects that the connection belongs to a pool and releases it instead of closing the socket, so the underlying
connection stays open and idle for the next `acquire()`:

```ts
const connection = await pool.acquire();
// ... use it ...
await connection.close(); // returns it to the pool; the socket stays open
```

This means the same `try { ... } finally { await connection.close(); }` pattern is safe to use whether `connection`
came from `new Connection(...)` or from `pool.acquire()` — in the first case it closes the socket, in the second it
releases the connection back to the pool.

Before the connection goes back, `close()` cleans it up:

- It rolls back an open transaction.
- It drops the connection's `listen()` subscriptions (since 3.18.3; before, they stayed open on the server).

If there is something to clean up while a query is still running, `close()` waits for that query first. With
`close(terminateWait)` it waits at most that long, and with `close(0)` not at all. If the query is still running then,
or if the server does not answer the cleanup within a second, the connection is closed for real, and the pool opens a
new one when it needs it.

Plain `close()` has no limit on that wait: if the network stops answering while the query runs, it does not return.
Pass a `terminateWait` where that can happen.

`pool.release(connection)` returns the connection as it is: an open transaction and any subscriptions stay with it, and
the next caller gets them. Prefer `connection.close()`.

## Closing the Pool

`Pool.close(terminateWait?)` shuts the whole pool down: it closes the shared notification connection (if one was
opened for `listen()`/`unListen()`), then drains and destroys every pooled connection, waiting up to `terminateWait`
ms (default `10000`) for connections still in use before forcing them closed.

A closed pool stays closed: `query()`, `execute()`, `acquire()` and the other methods that need a pooled connection
reject with `Pool is closed`. Call `start()` to open it again:

```ts
await pool.close();
await pool.query('select 1'); // rejects: Pool is closed

await pool.start();
await pool.query('select 1'); // works
```

:::note Since 3.18.2
With earlier versions a closed pool could open again by itself on the next query. The change comes from
`lightning-pool` 4.15.3, which 3.18.2 requires.
:::

## Pool Events

```ts
pool.on('acquire', connection => console.log('acquired', connection.processID));
pool.on('release', connection => console.log('released', connection.processID));
pool.on('destroy', connection => console.log('destroyed', connection.processID));
pool.on('error', err => console.error('pool error', err));
```

- **`acquire`** — a connection was checked out (from `acquire()` or an internal `query()`/`execute()`/`prepare()`
  call).
- **`release`** — a connection was returned to the pool.
- **`destroy`** — a connection was removed from the pool (idle timeout, validation failure, or shutdown).
- **`error`** — an error occurred that isn't tied to a specific in-flight call.

`Pool` also forwards `'debug'`, `'execute'`, and `'query'` from each connection it acquires, as long as a listener
for that event was already registered on the pool — useful for centralized logging without attaching a listener to
every individual `Connection`.

A pool can also be pointed at a cluster of several servers instead of one — see
[Multi-Host & Failover](./multi-host.md) for `hosts`/`targetSessionAttrs`, which work the same way on a `Pool` as
on a single `Connection`.

## See Also

- [Single Connection](./single-connection.md)
- [Connection Strings](./connection-strings.md)
- [Multi-Host & Failover](./multi-host.md)
- [API: Pool](../reference/classes/Pool.md)
