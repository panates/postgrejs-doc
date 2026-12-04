---
sidebar_position: 6
---

# parseDate

Parses PostgreSQL's text `date` output into a JavaScript `Date` (or `Infinity`/`-Infinity` for PostgreSQL's `infinity`/`-infinity` values).

## parseDate(str, utc?, dateStyle?)

| Parameter | Type      | Default | Description                                              |
|-----------|-----------|---------|--------------------------------------------------------------|
| str       | `string`  |         | A `date`-formatted string, e.g. `2024-01-31`                 |
| utc       | `boolean` | `false` | If true, the value is interpreted/constructed as UTC          |
| dateStyle | `{ style: 'SQL' \| 'Postgres' \| 'German'; dayFirst: boolean }` |         | The session's `DateStyle` when it is not ISO; it says whether `01/02/2024` is January or February |

Returns: `Date | number`

Returns a `number` (`Infinity`/`-Infinity`) for PostgreSQL's `infinity`/`-infinity` special values, or an invalid `Date` if the string does not match the expected pattern; otherwise a `Date`.
