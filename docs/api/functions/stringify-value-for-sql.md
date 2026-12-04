---
sidebar_position: 11
---

# stringifyValueForSQL

:::warning
In the next release (after 3.17.1), `stringifyValueForSQL()` is deprecated: nothing in the driver uses it any more, and it will be removed in the next major version. Send values as parameters, or write the statement with the [`sql`](./sql-tag.md) tag and render it with [`QueryRequest.stringify()`](./sql-tag.md#stringifyoptions).
:::

## stringifyValueForSQL(v, options?, encode?)

| Parameter | Type                                            | Description                                    |
|-----------|--------------------------------------------------|---------------------------------------------------|
| v         | `any`                                             | The value to stringify                              |
| options   | [`DataMappingOptions`](../interfaces/data-mapping-options.md) | Data mapping options passed through to `encode`   |
| encode    | `EncodeTextFunction`                              | Applied to every value that is not `null`/`undefined`, a boolean or an array, numbers and strings included, before the rules below |

Returns: `string`

Converts a single JS value into a SQL-literal-safe expression for splicing into SQL text: `null` for `null`/`undefined`, `true`/`false` for booleans, an `ARRAY[...]` expression for arrays (via `stringifyArrayForSQL`; unlike the parameter path, this always writes one, with no unspecified-text shortcut for a numeric array), a quoted `'...'::uuid` for UUID strings, a bare quoted literal with no cast for a `Date` (its own offset included, so it means the same inlined as it does bound) or a plain string, and the number's own text, unquoted, for a number/`bigint` (`5`).

For any other object, [`DataTypeMap.determine()`](../classes/data-type-map.md#determine) is asked which type it is, the same way it would be if the value were bound as a parameter instead, so a `Point`, a `Range`, an `Interval`, or a `Buffer` is written through that type's own `encodeText()` and cast, e.g. `'(1,2)'::point`, rather than through `JSON.stringify`. Only an object no registered type claims falls back to a quoted `'...'::json`. A `Range` built without a type OID throws instead of silently becoming JSON (see [API: Range](../classes/range.md)), since nothing about a bare `Range` says which of the six range types it's meant to be.
