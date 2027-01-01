---
sidebar_position: 2
---

# Features

## Library Overview

- **Language** — Pure JavaScript, with no native/binary dependencies to compile or ship.
- **Strictly typed** — Written entirely in TypeScript, with types shipped alongside the package.
- **Modern module format** — Ships as ESM; Node 22.12+ can `require()` it from CommonJS code as well.
- **Promise-based API** — Every asynchronous operation returns a promise instead of taking a callback.
- **Rigorously tested** — A test suite covering the wire protocol, every data type, and connection-handling edge case, run on every push across Node 22, 24 and 26 against PostgreSQL 12, 16, 18 and 19, and under Bun against 18.

## Features

- **Connection Management** — Supports both a single connection and a connection pool. See [Single Connection](../connecting/single-connection.md) and [Connection Pooling](../connecting/pooling.md).
- **Binary Wire Protocol** — Implements the full binary wire protocol for all PostgreSQL data types. See [Data Types & Type Mapping](../querying/data-types.md).
- **Exact Numerics & Rich Types** — `numeric` and `money` decode to a `number` when a double holds the value exactly and to a `Numeric` otherwise, never silently losing digits; `decimalAsString` reads either as the exact decimal string instead, with no currency symbol or grouping. Geometric values (`point`, `box`, `circle`, `line`, `path`, `polygon`), `interval`, and the range/multirange family each decode to a class of their own that round-trips through its own type via `toPostgres()`/`toString()`, and serializes as its own fields via `toJSON()`. Native decoding for network types (`inet`/`cidr`/`macaddr`), bit strings, `tsvector`/`tsquery`/`jsonpath`, and the system-column types (`tid`, `xid`/`xid8`/`cid`, `pg_lsn`) too. `unknownTypesAsString` asks the server for text on anything still unregistered instead of handing back a `Buffer`. See [Data Types & Type Mapping](../querying/data-types.md).
- **Temporal Support** — `temporalTypes` decodes `date`/`time`/`timestamp`/`timestamptz`/`interval` into `Temporal.PlainDate`/`PlainTime`/`PlainDateTime`/`ZonedDateTime`/`Duration` instead of `Date`, with the microseconds PostgreSQL actually stores and no zone guessing. See [Temporal Values](../querying/data-types.md#temporal-values).
- **Transaction Modes** — `startTransaction()`, `transaction(fn)` and `Pool.transaction(fn)` all take the isolation level, read-only flag and deferrable flag on the `BEGIN` itself, one round trip instead of two for a separate `SET TRANSACTION`. See [Transaction Modes](../transactions/transactions-and-savepoints.md#transaction-modes).
- **Reported Connection Loss** — A backend killed by an administrator, a failover, or a network fault rejects the in-flight call and fires `Connection`'s `'error'`/`'close'` and `Pool`'s `'destroy'`/`'error'` events with a `ConnectionLostError` carrying `code: '08006'` and the backend's process id — told apart from an application-requested `close()` by that code, without an `instanceof` check. See [Error Handling](../reliability/error-handling.md#lost-connections).
- **Server Notices** — A `RAISE NOTICE` or PostgreSQL's own "table does not exist, skipping" arrives as a `'notice'` event on `Connection`/`Pool`, shaped like a `DatabaseError` but never rejecting the call it came from. See [Error Handling: Server Notices](../reliability/error-handling.md#server-notices).
- **Prepared Statements** — Named prepared statements for optimized query execution, plus a per-connection cache that reuses one automatically for SQL the connection has run before — a repeated query costs `Bind`/`Execute` instead of parsing again, worth 3.2x on fifty concurrent calls and 2.9x again on a query inside an open transaction. On by default, `prepare: false` to opt out. See [Prepared Statements](../querying/prepared-statements.md) and [Extended Query: Automatic Statement Caching](../querying/extended-query.md#automatic-statement-caching).
- **Statement-Level Rollback** — Inside a transaction, each statement runs under a savepoint of its own by default, so a failed statement leaves the transaction usable instead of aborting the whole block. The `SAVEPOINT`/`RELEASE` pair travels in the statement's own round trip, so neither costs a round trip of its own. `rollbackOnError: false` to opt out. See [Transactions & Savepoints](../transactions/transactions-and-savepoints.md#error-handling-rollbackonerror).
- **Scoped Transactions** — `transaction(fn)` commits when the callback returns and rolls back when it throws, on a connection or straight from the pool; a nested call takes a savepoint instead of a second `BEGIN`. See [Scoped Transactions](../transactions/transactions-and-savepoints.md#scoped-transactions-transactionfn).
- **Complete Results** — `query()` returns every row a statement produces by default. An explicit `fetchCount` limits the rows returned, and the limit is never silent: the result carries `suspended: true` when the server stopped there, so a prefix is never mistaken for the whole answer. See [`fetchCount` and suspended results](../querying/extended-query.md#fetchcount-and-suspended-results).
- **Cursors** — Cursors backed by a fast double-linked cache, iterable a row at a time with `for await` and closed automatically when the loop ends. See [Cursors](../querying/cursors.md).
- **Batch Execution** — `executeBatch()` runs one prepared statement over many parameter sets under a single `Sync`, reporting each set's row count — 1000 updates in 20ms where the same calls pipelined individually take 188ms. See [Prepared Statements](../querying/prepared-statements.md#batch-execution).
- **Notifications** — A high-level API for PostgreSQL notifications (LISTEN/NOTIFY), for real-time data updates. Channel names are quoted and case-folded to match what the server actually delivers, instead of being restricted to a pattern. See [Notifications](../realtime/notifications.md).
- **Values as Text** — `fetchAsString` asks the server for specific columns in its own text format and hands the bytes back unparsed — any OID, exact and never reconstructed from a decoded value. See [Fetching as String](../querying/data-types.md#fetching-as-string).
- **Extensibility** — Data types and type mapping can be extended for custom requirements; a type can opt out of parameter type inference with `inferrable: false` while still decoding its own columns. See [Data Types & Type Mapping](../querying/data-types.md).
- **Parameter Binding** — Bind parameters with OID mappings for precise and efficient query execution. See [Query Parameters](../querying/query-parameters.md).
- **Array Handling** — Supports multidimensional arrays with fast binary encoding/decoding.
- **Performance Optimization** — Shared buffers keep memory use low and improve performance. See [Benchmarks](./benchmarks.md).
- **Authorization** — Supports password authentication methods including cleartext, MD5, and SASL (SCRAM-SHA-256). See [SSL/TLS & Authentication](../connecting/ssl-tls.md).
- **Bulk Import/Export** — `COPY TO STDOUT` and `COPY FROM STDIN` as Node streams, with backpressure in both directions, plus `copyFromRows()`, which encodes rows straight into binary `COPY`. That is around 4x faster than the CSV equivalent, with no text escaping to get wrong. It takes arrays or objects from anything iterable, so a file larger than memory streams in. See [COPY TO / COPY FROM](../bulk-data/copy.md).
- **Query Pipelining** — Pooled queries can share connections so a burst isn't capped by pool size, opt-in per call. `pipeline()` goes further for a known set of statements: several different ones travel under a single `Sync`, so they cost one round trip instead of one each and commit or roll back together. This is around 2x faster than the same calls through `Promise.all()`, which is already pipelined. Statements the connection has run before bind to their cached prepared names, so a repeated set sends no `Parse` at all — worth 2.5x on twenty statements. See [Connection Pooling](../connecting/pooling.md#pipelining) and [Extended Query: Multi-Statement Pipelines](../querying/extended-query.md#multi-statement-pipelines).
- **Dynamic SQL** — A `sql` tag builds statements from composable fragments: values become parameters, names are quoted, and `sql.values()`/`sql.set()` write INSERT and UPDATE clauses from objects. See [The sql Template Tag](../querying/sql-tag.md).
- **Cloudflare Workers** — Runs on workerd under `nodejs_compat` with nothing else installed, TLS included (through the runtime's own `startTls()`, for servers whose certificate chains to a public CA), and [Hyperdrive](https://developers.cloudflare.com/hyperdrive/) for everything else. Since 3.14.0. See [Cloudflare Workers](../connecting/cloudflare-workers.md).
- **Browsers** — Connects from a browser, or any runtime with a global `WebSocket`, through a WebSocket relay given as a `ws://` or `wss://` host. The package's `browser` export condition hands bundlers a self-contained ES module (114 kB gzipped). Since 3.17.0. See [Browsers & WebSocket Relays](../connecting/browsers.md).
- **Multiple Hosts** — A connection can list several servers and pick one by role (`targetSessionAttrs`), so a cluster that has failed over is found on the next connect. See [Multi-Host & Failover](../connecting/multi-host.md).
- **Large Objects** — File-like access to binary data stored outside the row: seek, partial reads, streams, for values past what a `bytea` column can hold. See [Large Objects](../bulk-data/large-objects.md).
- **Logical Replication** — `LogicalReplication` streams committed row changes as an async iterable, decoding `pgoutput` itself, with client-side filtering and positions confirmed as you consume. See [Logical Replication](../bulk-data/logical-replication.md).
- **Channel Binding** — SCRAM authentication binds itself to the TLS channel when the server offers it, the way libpq does by default, so a relayed login is detected even where the certificate isn't verified. See [SSL/TLS & Authentication](../connecting/ssl-tls.md).
- **Two-Phase Commit** — `prepareTransaction()` leaves a transaction waiting under a name for `commitPrepared()`/`rollbackPrepared()`, from any connection. See [Two-Phase Commit](../transactions/two-phase-commit.md).
- **Cancellation** — Any call takes an `AbortSignal`, which also gives per-query timeouts via `AbortSignal.timeout()`. See [Cancellation & Timeouts](../reliability/cancellation.md).
- **Flexible Data Retrieval** — Can return both array and object rows to suit different data processing needs.
- **Resource Management** — Automatic disposal of resources with the `using` syntax ([TC39 Explicit Resource Management](https://github.com/tc39/proposal-explicit-resource-management)). See [Resource Management](../reliability/resource-management.md).
- **Long Cancel Key** — Opt in to protocol 3.2 (PostgreSQL 18+) with `longCancelKey`, so a `cancel()` in progress can't be forged by an attacker guessing a short secret key. See [Cancellation & Timeouts](../reliability/cancellation.md#long-cancellation-keys-postgresql-18).
- **Legacy Function Call Protocol** — `callFunction()` calls a function by OID directly over the wire, bypassing SQL entirely, kept for protocol completeness even though `SELECT func(...)` covers the same ground. See [Function Call Protocol](../realtime/function-call.md).
- **Graceful Protocol Renegotiation** — A server that doesn't recognize a requested protocol version or startup option reports back instead of erroring out, surfaced on `Connection.protocolNegotiation`. See [Cancellation & Timeouts](../reliability/cancellation.md#long-cancellation-keys-postgresql-18).
- **Observability** — Queries, scripts, prepared statements, pipelines, cursor fetches, COPY, transaction commands, pool acquires and connection attempts are published on Node's `diagnostics_channel`, with five more channels for pool activity; nothing is published while nobody listens. `postgrejs-otel` turns them into OpenTelemetry spans and database client metrics, with an optional sqlcommenter comment that ties a row in `pg_stat_activity` to its trace. Since 3.15.0. See [Tracing Channels](../observability/tracing-channels.md) and [OpenTelemetry](../observability/opentelemetry.md).

## Feature Comparison

How postgrejs compares to [`pg`](https://github.com/brianc/node-postgres) (node-postgres) and [`postgres`](https://github.com/porsager/postgres) (postgres.js) — versions compared: **postgrejs 3.17.0, pg 8.23.0, postgres.js 3.4.9**. ✅ built in · 🟡 partial or needs a separate package · ❌ not supported.

| Feature | postgrejs | pg | postgres.js |
|:---|:---:|:---:|:---:|
| ***Packaging*** |  |  |  |
| Packages to install | 1 | 4 <sup><a href="#note-1">1</a></sup> | 1 |
| Module system | ESM | ESM/CJS | ESM/CJS |
| Language | TS | JS <sup><a href="#note-2">2</a></sup> | JS <sup><a href="#note-3">3</a></sup> |
| Cloudflare Workers | ✅ <sup><a href="#note-28">28</a></sup> | 🟡 <sup><a href="#note-29">29</a></sup> | ✅ <sup><a href="#note-30">30</a></sup> |
| ***Wire protocol*** |  |  |  |
| Protocol version | 3.2 | 3.0 | 3.0 |
| Simple Query protocol | ✅ | ✅ | ✅ |
| Extended Query protocol | ✅ | ✅ | ✅ |
| Text wire format | ✅ | ✅ | ✅ |
| Binary wire format | ✅ | 🟡 <sup><a href="#note-4">4</a></sup> | ❌ <sup><a href="#note-5">5</a></sup> |
| Per-column format selection | ✅ | ❌ | ❌ |
| Long cancel key (opt-in) | ✅ | ❌ | ❌ |
| Legacy Function Call protocol | ✅ | ❌ | ❌ |
| Graceful protocol renegotiation | ✅ | ❌ | ❌ |
| ***High-level API*** |  |  |  |
| Object and array row modes | ✅ | ✅ | ✅ |
| Dynamic SQL helpers | ✅ `sql` tag | ❌ | ✅ |
| Per-query type mapping | ✅ | ❌ <sup><a href="#note-6">6</a></sup> | ❌ <sup><a href="#note-6">6</a></sup> |
| Query cancellation | ✅ AbortSignal | ✅ | ✅ |
| Per-query timeout | ✅ AbortSignal | ✅ | ❌ <sup><a href="#note-7">7</a></sup> |
| Reference counters | Connection · Statement | ❌ | ❌ |
| Caller kept in async error stacks | ✅ | 🟡 <sup><a href="#note-8">8</a></sup> | 🟡 <sup><a href="#note-9">9</a></sup> |
| Error located in the SQL text | ✅ line and mark | 🟡 offset | 🟡 offset |
| TC39 Explicit Resource Management | ✅ | ❌ | ❌ |
| ***Querying*** |  |  |  |
| Query parameters | ✅ | ✅ | ✅ |
| Parameter type casting | ✅ | 🟡 <sup><a href="#note-10">10</a></sup> | ✅ |
| Prepared statements <sup><a href="#note-24">24</a></sup> | ✅ automatic | ✅ manual | ✅ automatic |
| Batch execution <sup><a href="#note-21">21</a></sup> | ✅ | ❌ | ❌ |
| Multi-statement round trip <sup><a href="#note-23">23</a></sup> | ✅ | ❌ | ❌ |
| Multi-statement scripts | ✅ | ✅ | ✅ |
| Server-side cursors | ✅ | 🟡 <sup><a href="#note-11">11</a></sup> | ✅ |
| `COPY TO` / `COPY FROM` | ✅ | 🟡 <sup><a href="#note-12">12</a></sup> | ✅ |
| Binary COPY encoding <sup><a href="#note-22">22</a></sup> | ✅ | ❌ | ❌ |
| Row count after a COPY | ✅ | ✅ | ❌ |
| ***Transaction management*** |  |  |  |
| Transaction API | ✅ | ❌ | ✅ |
| Savepoints | ✅ | ❌ | ✅ |
| Statement-level rollback <sup><a href="#note-25">25</a></sup> | ✅ automatic | ❌ | 🟡 manual |
| Scoped transaction helper <sup><a href="#note-26">26</a></sup> | ✅ nests | ❌ | ✅ |
| Two-phase commit API | ✅ | ❌ | 🟡 <sup><a href="#note-13">13</a></sup> |
| ***Session management*** |  |  |  |
| Built-in connection pool | ✅ | ✅ | ✅ implicit |
| Pipelining on one connection | ✅ opt-in/call | ✅ opt-in/client | ✅ automatic |
| Graceful shutdown | ✅ | ❌ <sup><a href="#note-14">14</a></sup> | ✅ |
| Multiple hosts | ✅ | ❌ | ✅ |
| LISTEN/NOTIFY | ✅ | 🟡 <sup><a href="#note-15">15</a></sup> | ✅ |
| Web browser support | ✅ <sup><a href="#note-37">37</a></sup> | ❌ <sup><a href="#note-38">38</a></sup> | ❌ |
| ***Data types*** |  |  |  |
| Text encoders | 125 | generic <sup><a href="#note-16">16</a></sup> | 14 |
| Text decoders | 125 | 44 | 12 <sup><a href="#note-17">17</a></sup> |
| Binary encoders | 121 <sup><a href="#note-27">27</a></sup> | ❌ | ❌ |
| Binary decoders | 125 | 16 | ❌ |
| Multidimensional arrays | ✅ binary | 🟡 text <sup><a href="#note-18">18</a></sup> | 🟡 text |
| ***Security*** |  |  |  |
| SSL/TLS | ✅ | ✅ | ✅ |
| Direct TLS negotiation (PG17) | ✅ | ✅ | ✅ |
| Cleartext, MD5, SCRAM-SHA-256 | ✅ | ✅ | ✅ |
| SCRAM channel binding (`-PLUS`) | ✅ default | ✅ opt-in | ❌ |
| ***Beyond querying*** |  |  |  |
| Logical replication | ✅ | 🟡 <sup><a href="#note-19">19</a></sup> | ✅ |
| Large object API | ✅ | ❌ | ✅ |
| Native libpq bindings | ❌ | 🟡 <sup><a href="#note-20">20</a></sup> | ❌ |
| ***Observability*** |  |  |  |
| `diagnostics_channel` events | ✅ <sup><a href="#note-31">31</a></sup> | ❌ | ✅ <sup><a href="#note-32">32</a></sup> |
| OpenTelemetry instrumentation | ✅ `postgrejs-otel` | 🟡 <sup><a href="#note-33">33</a></sup> | ❌ <sup><a href="#note-34">34</a></sup> |
| Spans beyond queries and connects | ✅ <sup><a href="#note-35">35</a></sup> | ❌ | ❌ |
| Database client metrics | ✅ operation and pool | 🟡 <sup><a href="#note-36">36</a></sup> | ❌ |
| Trace context in the SQL comment | ✅ | 🟡 | ❌ |

Every row was checked against each library's own source rather than its documentation. The numbered notes
below explain the 🟡 and ❌ entries and the rows that need more than a mark.

### Notes on the comparison

- <a id="note-1"></a><sup>1</sup> What it takes to reach the feature set above. PostgreJS and postgres.js ship everything in the one package you import; `pg` needs `pg-cursor` for cursors, `pg-query-stream` for row streams and `pg-copy-streams` for COPY, each installed and versioned separately.
- <a id="note-2"></a><sup>2</sup> Types come from the separate `@types/pg`; only the `pg-protocol` and `pg-connection-string` sub-packages are written in TypeScript.
- <a id="note-3"></a><sup>3</sup> Ships a hand-maintained `.d.ts`.
- <a id="note-4"></a><sup>4</sup> Results only - parameters are always stringified. Opt-in per query or per client, and all columns at once. No binary parser is registered for `bytea`, and binary arrays decode only `int4`, `int8` and `text` elements.
- <a id="note-5"></a><sup>5</sup> Both format-code counts are hardcoded to zero and parameters are stringified, so everything on the wire is text.
- <a id="note-6"></a><sup>6</sup> Global or per-client (pg) and per-instance (postgres.js), but not per query.
- <a id="note-7"></a><sup>7</sup> Connection-level timeouts only.
- <a id="note-8"></a><sup>8</sup> Restored by calling `Error.captureStackTrace` from the promise's own rejection handler, where the synchronous stack is already gone - the caller's frames come from Node's async stack traces, so they survive an awaited chain but not a `.then()`/`.catch()` one, and the callback API gets none at all.
- <a id="note-9"></a><sup>9</sup> Captured at the tagged template, four frames deep; `sql.unsafe()` gets none.
- <a id="note-10"></a><sup>10</sup> A `types` array on the query config does reach the Parse message, but the same field doubles as the result parser override, so any row-returning query throws inside pg's own handler. Verified usable only for statements that return no rows (pg 8.23.0).
- <a id="note-11"></a><sup>11</sup> Core has the row-limit primitive; the cursor and stream APIs are separate packages.
- <a id="note-12"></a><sup>12</sup> The core `Query` refuses COPY IN; `pg-copy-streams` is required.
- <a id="note-13"></a><sup>13</sup> `sql.prepare(name)` runs `PREPARE TRANSACTION` inside `begin`, but there is no helper for the other half - `COMMIT PREPARED` / `ROLLBACK PREPARED` have to be written as raw SQL.
- <a id="note-14"></a><sup>14</sup> `end()` destroys the socket when a query is still in flight, so the query is aborted rather than awaited; only a client in pipeline mode waits for drain first.
- <a id="note-15"></a><sup>15</sup> On the client only - the pool does not forward notifications.
- <a id="note-16"></a><sup>16</sup> pg has no per-OID text encoders: a parameter is converted by its JavaScript type rather than by the type it is going into, so there is no count to give.
- <a id="note-17"></a><sup>17</sup> Plus every array type, whose OIDs are read from the catalog when a connection opens rather than registered ahead of time.
- <a id="note-18"></a><sup>18</sup> Its binary array decoder covers only `int4`, `int8` and `text` elements, so everything else falls back to text anyway.
- <a id="note-19"></a><sup>19</sup> A connection flag exists, but nothing decodes the stream.
- <a id="note-20"></a><sup>20</sup> `pg-native` swaps the pure JavaScript protocol for libpq, and its own documentation lists what stops working with it: `pg-cursor`, `pg-query-stream` and `pg-copy-streams` all "operate directly on the binary stream and therefore are incompatible" - so server-side cursors, row streaming and COPY are what it costs.
- <a id="note-21"></a><sup>21</sup> One statement executed over many parameter sets behind a single `Sync`, each set's row count reported separately. pg and postgres.js both emit a `Sync` per execution (`syncBuffer` in pg's `connection.js`, the concatenated `ExecuteUnnamed` in postgres.js's), so a burst of executions costs a server round of implicit-transaction bookkeeping each, pipelined or not. Writing one multi-row statement by hand is a separate approach that all three support, and both PostgreJS and postgres.js ship value builders for it - it is faster still where it applies, but it is one statement rather than many, and PostgreSQL's 65535-parameter ceiling bounds it.
- <a id="note-22"></a><sup>22</sup> Turning JavaScript rows into the binary `COPY` format, rather than carrying a payload the caller formatted first. All three can carry a `COPY` stream, but only as bytes: postgres.js hands back a `Writable` that wraps raw chunks in `CopyData`, and pg reaches the same point through `pg-copy-streams`. Producing the format needs a binary encoder per type, which neither driver has - see Binary encoders above, where the same gap shows up for query parameters. The capability is still reachable with pg through a third package, `pg-copy-streams-binary`, which brings its own encoders; postgres.js has no equivalent.
- <a id="note-23"></a><sup>23</sup> Several different statements sent under one `Sync`, so they cost a single round of the server's transaction bookkeeping rather than one each, arrive as one implicit transaction, and come back as per-statement results. Distinct from the Pipelining row above, which is about not waiting between queries: all three do that, and all three still close every statement with its own `Sync` - pg sends one immediately after each Execute (`query.js`), and postgres.js concatenates Execute and Sync into a single constant (`ExecuteUnnamed`). Atomicity on its own is reachable anywhere with an explicit `BEGIN`/`COMMIT`; what that cannot recover is the round trip, since the per-statement Syncs and two extra statements remain.
- <a id="note-24"></a><sup>24</sup> Whether a repeated query is parsed again every time. PostgreJS and postgres.js both keep a per-connection cache keyed on the SQL and reuse a server-side statement, so a repeat costs `Bind`/`Execute` rather than `Parse`/`Bind`/`Describe`/`Execute`; pg prepares only the statements you name yourself (`query.js`: "named queries must always be prepared"), with nothing caching by SQL text. The two automatic ones differ in when they start: postgres.js on first sight, PostgreJS on the second use, which leaves a genuinely one-shot query at its unprepared cost. Both default to on and both take `prepare: false`, which matters for PgBouncer in transaction pooling mode before 1.21, where a named statement does not survive to the next call.
- <a id="note-25"></a><sup>25</sup> Whether one failed statement inside a transaction leaves the rest of the block runnable. PostgreJS puts every statement under a savepoint of its own by default (`rollbackOnError`), rolling back to it when the statement fails, and carries the `SAVEPOINT`/`RELEASE` pair inside the statement's own round trip rather than paying a round trip for each. postgres.js has savepoints, but as a scope the caller opens around a callback (`savepoint(name, fn)` in `src/index.js`), so a statement is protected only where someone wrapped it; pg has no savepoint handling in `lib/` at all, so a failed statement leaves the block aborted until the caller rolls back themselves.
- <a id="note-26"></a><sup>26</sup> Whether the library runs a callback inside a transaction for you, committing or rolling back on the way out. PostgreJS has `transaction(fn)` on both a connection and the pool, and a call made inside one already open takes a savepoint, so nesting needs nothing from the caller. postgres.js has `sql.begin(fn)` (`src/index.js`), where a nested scope is opened explicitly with `sql.savepoint(fn)` instead. pg has no such helper in `lib/` - `BEGIN` and `COMMIT` are statements the caller sends, and getting a transaction onto one connection is the caller's problem too.
- <a id="note-27"></a><sup>27</sup> Every registered type but `tsvector` and `tsquery`, which have none deliberately: the server's own input parser is what sorts and deduplicates a vector and what defines a query's grammar, so encoding either here would make the same text mean one thing written as a literal and another bound as a parameter. They are sent as text instead, which is exact.
- <a id="note-28"></a><sup>28</sup> PostgreJS runs on workerd under `nodejs_compat` with nothing installed and no build of its own. Measured end to end: a plain connection against PostgreSQL 18, and a TLS one against a managed PostgreSQL 18 whose certificate comes from Let's Encrypt - the same server refusing the connection outright (`28000 connection is insecure`) when `sslmode` is dropped, which is what makes the encrypted one mean something. TLS opens a socket of the runtime's own and upgrades it with `startTls()`, since `tls.connect({ socket })` is not something workerd can carry out. Three limits are the runtime's, and all three libraries have them: `ca`, `cert` and `rejectUnauthorized` have nowhere to go (workerd's TLS options are `{ expectedServerHostname?: string }`, so a self-signed certificate cannot be trusted and a local server cannot be reached over TLS at all); `sslnegotiation=direct` cannot announce the `postgresql` ALPN protocol, and is refused by name here; and SCRAM channel binding has no server certificate to bind to, so `channelBinding: 'require'` is refused and the default `prefer` authenticates without it. Hyperdrive is the other way in, terminating TLS in Cloudflare's own network - checked here against its binding. See [Cloudflare Workers](../connecting/cloudflare-workers.md).
- <a id="note-29"></a><sup>29</sup> pg reaches workerd through `pg-cloudflare`, a separate package it carries as an optional dependency and selects at runtime (`lib/stream.js`, on `navigator.userAgent`). That package wraps `cloudflare:sockets` and upgrades with `startTls()`, the same way PostgreJS does, so TLS works and the three runtime limits in <a href="#note-28">note 28</a> apply to it as well. The difference is the packaging: a second package to install, and nothing happening at all if it was not installed.
- <a id="note-30"></a><sup>30</sup> postgres.js ships a build for the runtime: a `workerd` condition in `exports` pointing at `cf/`, whose polyfills shim `net`/`tls` onto `cloudflare:sockets` including `startTls({ servername })`. One package, the right code chosen by the resolver, TLS included.
- <a id="note-31"></a><sup>31</sup> Nine tracing channels (query, execute, prepare, prepared statement execute, pipeline, cursor fetch, COPY, connect, pool acquire) and five plain ones for pool activity, all under `postgrejs:`. Nothing is published while nobody subscribes.
- <a id="note-32"></a><sup>32</sup> Added in postgres.js 4.1.0, newer than the 3.4.9 the rest of the table compares: tracing channels for queries, connects and `sql.begin` transactions, and plain ones for pool events and notices.
- <a id="note-33"></a><sup>33</sup> `@opentelemetry/instrumentation-pg`, a separate package from the OpenTelemetry project. It wraps `Client.query`, `Client.connect` and the pool's `connect`, so prepared statements, transaction commands, cursor reads and COPY streams show up only as whatever `client.query()` call started them. Its SQL comment is skipped for named statements.
- <a id="note-34"></a><sup>34</sup> No instrumentation package; its README shows how to build query spans from the `postgres:query` channel by hand.
- <a id="note-35"></a><sup>35</sup> Separate spans for statement preparation, prepared statement execution, transaction commands, pipelines, each cursor fetch (linked to the query that opened the cursor) and COPY.
- <a id="note-36"></a><sup>36</sup> `db.client.operation.duration` and three pool metrics: connection count, maximum and pending requests. PostgreJS also records returned rows, timeouts, the minimum idle setting, and the time to create, wait for and use a connection.
- <a id="note-37"></a><sup>37</sup> The `browser` export condition gives bundlers a self-contained build, and a `ws://` or `wss://` host carries the wire protocol through a WebSocket relay to PostgreSQL. Checked by hand in Chrome 156 against PostgreSQL 18, and in CI through a relay on Node and Bun. See [Browsers & WebSocket Relays](../connecting/browsers.md).
- <a id="note-38"></a><sup>38</sup> pg opens its connection with `net` (`lib/stream.js`) and has no `browser` build, and `pg-cloudflare` resolves to an empty module outside workerd. Neon's `@neondatabase/serverless` speaks the protocol over WebSocket, but it is a separate fork of pg, not pg itself.

For real-world performance numbers backing up "Performance Optimization" above, see [Benchmarks](./benchmarks.md).
