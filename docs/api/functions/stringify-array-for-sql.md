---
sidebar_position: 10
---

# stringifyArrayForSQL

:::warning
In the next release (after 3.17.1), `stringifyArrayForSQL()` is deprecated: nothing in the driver uses it any more, and it will be removed in the next major version. Send values as parameters, or write the statement with the [`sql`](./sql-tag.md) tag and render it with [`QueryRequest.stringify()`](./sql-tag.md#stringifyoptions).
:::

## stringifyArrayForSQL(v, options?, encode?)

| Parameter | Type                                            | Description                                    |
|-----------|--------------------------------------------------|---------------------------------------------------|
| v         | `any[]`                                          | The array to stringify                             |
| options   | [`DataMappingOptions`](../interfaces/data-mapping-options.md) | Data mapping options passed through to `encode`   |
| encode    | `EncodeTextFunction`                              | Function used to encode each element               |

Returns: `string`

Produces a PostgreSQL `ARRAY[...]` constructor expression (e.g. `ARRAY[1,2,3]`) suitable for splicing directly into SQL text. Each element is written by [`stringifyValueForSQL()`](./stringify-value-for-sql.md), and the constructor itself gets no cast. [`QueryRequest.stringify()`](./sql-tag.md#stringifyoptions) does not use this function; it encodes values through the type map itself.
