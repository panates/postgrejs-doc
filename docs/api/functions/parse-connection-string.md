---
sidebar_position: 5
---

# parseConnectionString

## parseConnectionString(str)

| Parameter | Type     | Description               |
|-----------|----------|-------------------------------|
| str       | `string` | A PostgreSQL connection string |

Returns: [`ConnectionConfiguration`](../interfaces/database-connection-params.md)

Parses a `postgres://`, `postgresql://`, `pg://`, `socket://`/`unix://` (Unix domain socket) or bare-path (`/var/run/...`) connection string into a configuration object, reading `host`, `port`, `user`, `password`, and the database name from the URL, plus the following query-string parameters: `host`, `db`, `schema`, `application_name`, `sslmode` (mapped to `requireSSL`), `channel_binding` (mapped to `channelBinding`), `sslnegotiation` (mapped to `sslNegotiation`) and `target_session_attrs` (mapped to `targetSessionAttrs`). A comma-separated host list in the authority (e.g. `postgres://a:5432,b:5433/db`) is parsed into `hosts`. A string without `://` is read as if `postgres://` came before it (`localhost:5432/mydb`). A `ws://`/`wss://` address, or a comma-separated list holding one, is returned unparsed as `{ host: str }` (see [WebSocket relay addresses](../../connecting/connection-strings.md#websocket-relay-addresses)). The libpq keyword form (`host=a port=5432`) is not supported.

Throws an `Error` if `channel_binding`, `sslnegotiation` or `target_session_attrs` carries an unrecognized value, and a `TypeError` if the string is not a valid URL.

See the [Connection Strings](../../connecting/connection-strings.md) guide for the supported string formats.
