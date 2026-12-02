---
sidebar_position: 7
---

# CommandResult

| Key          | Type                                | Default | Description                                       |
|--------------|--------------------------------------|---------|-----------------------------------------------------|
| command      | `string`                             |         | Name of the command (`INSERT`, `SELECT`, `UPDATE`, etc.) |
| fields       | [`FieldInfo[]`](./field-info.md)       |         | Contains information about fields in column order |
| rows         | `Row[]`                              |         | Contains array of row data                        |
| rowType      | `'array' \| 'object' \| 'custom'`      |         | Row shape. `'custom'` when a [`RowDecoder`](../classes/row-decoder.md) subclass was supplied via `rowDecoder`, since there's no way to know what shape it returns |
| executeTime  | `number`                             |         | Time elapsed to execute the command                |
| suspended    | `boolean`                            |         | `true` when an explicit [`fetchCount`](./query-options.md) stopped the server before the statement ran to completion; `rows` is then a prefix, not the whole result. Only ever set when `fetchCount` was given; the default fetches every row. See [`fetchCount` and suspended results](../../querying/extended-query.md#fetchcount-and-suspended-results). |
| rowsAffected | `number`                             |         | Rows changed by `INSERT`/`UPDATE`/`DELETE`/`MERGE` (`MERGE` needs PostgreSQL 15+ and reports one total across all its actions). Left `undefined` for every other command, `SELECT` included, because the count those report is rows returned, not rows affected; `rowCount` has that count. |
| rowCount     | `number`                             |         | The row count in the server's command tag, as sent, for every command whose tag carries one: `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `SELECT`, `MOVE`, `FETCH` and `COPY`. For `SELECT` and `FETCH` it is the number of rows returned, for `MOVE` the number of rows the cursor moved past; it is the figure `pg` reports as `rowCount`. `undefined` for a command whose tag has no count (`SHOW`, `CREATE TABLE`) and when the statement stopped at `fetchCount` before completing. Since 3.17.0 |

`rowsAffected` and `rowCount` answer different questions. `rowsAffected` counts rows a statement changed, so it stays `undefined` for a `SELECT` or a `MOVE`; `rowCount` repeats whatever count the command tag carried:

```ts
const r = await connection.query('move 3 in cur');
r.rowCount;     // 3
r.rowsAffected; // undefined: a MOVE changes nothing
```

A `COPY` runs through [`copyTo()`](../classes/connection.md#copyto) or [`copyFrom()`](../classes/connection.md#copyfrom), whose [streams](../classes/copy-stream.md) have a `rowCount` of their own.
