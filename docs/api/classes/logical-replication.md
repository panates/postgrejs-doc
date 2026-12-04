---
sidebar_position: 8
---

# LogicalReplication

Streams row-level changes out of PostgreSQL as they are committed, using the `pgoutput` logical decoding plugin. It owns its own connection rather than borrowing one from a [Pool](./pool.md): a connection that has run `START_REPLICATION` is in a streaming mode it never leaves, so none of [Connection](./connection.md)'s own API works on it afterwards.

It is an async iterable: iterating it starts replication automatically.

```ts
import { LogicalReplication } from 'postgrejs';

const sub = new LogicalReplication({
  host: 'localhost',
  database: 'my_database',
  publication: 'my_pub',
});
for await (const change of sub) {
  if (change.command === 'insert') await index.add(change.row);
}
```

The loop is the backpressure: nothing is read from the socket while the loop body is running, so a slow consumer slows the stream instead of filling memory. Leaving the loop (by `break`, by throwing, or by calling `close()`) ends the subscription cleanly.

Each change is confirmed to the server when the *next* one is pulled, not when it is handed over. A consumer that crashes half way through therefore sees that change again on the next run rather than losing it, and no caller has to remember to call `ack()` themselves.

## Constructor

`new LogicalReplication(options: LogicalReplicationOptions)`

| Argument | Type                                              | Default | Description        |
|----------|----------------------------------------------------|---------|--------------------------|
| options  | [LogicalReplicationOptions](#logicalreplicationoptions) |    | Subscription options      |

### LogicalReplicationOptions

Extends [ConnectionConfiguration](../interfaces/database-connection-params.md), so everything a [Connection](./connection.md) takes is accepted here too.

| Property             | Type                          | Default                | Description                                                                                                                    |
|-----------------------|-------------------------------|-------------------------|------------------------------------------------------------------------------------------------------------------------------------|
| publication           | `string \| string[]`           |                          | Publication(s) to subscribe to; must already exist on the server                                                                    |
| slot                   | `string`                       | a random `postgrejs_*` name | Replication slot name. A slot is what makes the server keep WAL until it is confirmed; the default is temporary and dropped when the connection ends |
| permanent              | `boolean`                      | `false`                 | Keep the slot after disconnecting. A permanent slot outlives the process and keeps WAL piling up until it is read or dropped        |
| commands               | `ChangeCommand[]`               |                          | Only these commands are yielded (`'insert' \| 'update' \| 'delete' \| 'truncate'`)                                                    |
| tables                 | `string[]`                     |                          | Only these tables are yielded, as `users` or `public.users`                                                                          |
| filter                 | `(change: Change) => boolean`  |                          | Anything the two options above cannot express                                                                                        |
| keepAliveIntervalMs    | `number`                       | `10000`                 | How often to tell the server where we are, in ms                                                                                      |

## Properties

| Key          | Type     | Readonly | Description                                       |
|--------------|----------|----------|--------------------------------------------------------|
| options      | `LogicalReplicationOptions` | true | The options this subscription was constructed with |
| slot         | `string` | true     | The replication slot this subscription is reading from  |
| confirmedLsn | `string` | true     | The last WAL position confirmed to the server, formatted as PostgreSQL's `X/X` LSN notation |

## Methods

### start()

Opens the connection, creates the replication slot if needed, and starts streaming. Iterating the subscription calls this automatically, so it is only needed to start streaming early.

`start(): Promise<void>`

### close()

Ends the subscription and closes its connection. In 3.17.1 it drops the replication slot first only if `start()` created it and `permanent` is `true`, so a permanent slot created under a random name (`permanent: true` with no `slot`) is dropped again; a temporary slot is not dropped explicitly, but the server drops it with the connection. In the next release (after 3.17.1), `close()` drops a temporary slot that `start()` created and keeps a permanent one, so a later subscription can resume from where this one confirmed.

`close(): Promise<void>`

```ts
await sub.close();
```

### ack()

Confirms everything up to the last change handed out. Called automatically the next time a change is pulled from the iterator; call it directly only to confirm sooner than that.

`ack(): Promise<void>`

### Symbol.asyncIterator()

Makes `LogicalReplication` usable with `for await...of`. Starts the subscription (via `start()`) if it has not been started yet, and calls `close()` when the loop ends for any reason.

`[Symbol.asyncIterator](): AsyncIterableIterator<Change>`

## Change

Shape of each value yielded by the async iterator.

| Property  | Type                              | Description                                                                                          |
|-----------|-----------------------------------|-----------------------------------------------------------------------------------------------------------|
| command   | `'insert' \| 'update' \| 'delete' \| 'truncate'` | The kind of change                                                                     |
| table     | `string`                          | Schema-qualified table name, e.g. `public.users`                                                           |
| schema    | `string`                          | Schema name                                                                                                 |
| relation  | `PgOutputRelation`                | The decoded relation (table) metadata from `pgoutput`                                                       |
| row       | `TupleValues \| undefined`        | The row after the change; absent for `delete` and `truncate`                                                |
| oldRow    | `TupleValues \| undefined`        | The row before the change, for `update` and `delete`. How much of it is present depends on the table's `REPLICA IDENTITY` — by default, only the primary key |
| lsn       | `bigint`                          | Where this change sits in the write-ahead log                                                                |
| timestamp | `Date \| undefined`                | Commit time of the transaction this change belongs to. In 3.17.1 it is read from the `commit` message, which `pgoutput` sends after the transaction's rows, so each change carries the commit time of the previous transaction, and changes of the first transaction get `undefined`. In the next release (after 3.17.1), it is read from the `begin` message and is the change's own transaction's commit time |
