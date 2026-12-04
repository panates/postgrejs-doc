---
sidebar_position: 9
---

# stringifyArrayLiteral

## stringifyArrayLiteral(value, options?, encode?)

| Parameter | Type                                            | Description                                                              |
|-----------|--------------------------------------------------|-----------------------------------------------------------------------------|
| value     | `any[]`                                          | The (possibly nested/multi-dimensional) array to stringify                |
| options   | [`DataMappingOptions`](../interfaces/data-mapping-options.md) | Data mapping options passed through to `encode`                           |
| encode    | `EncodeTextFunction`                              | Function used to encode each leaf element before quoting                  |

Returns: `string`

Produces PostgreSQL's curly-brace array literal syntax (e.g. `{1,2,NULL}`), inferring dimensions from the input array. A `null`/`undefined` element is written as `NULL`, and a number or `bigint` whose text is plain digits is written bare; every other element is double-quoted, escaping embedded backslashes/double quotes. Used to encode array values as text for the wire protocol.
