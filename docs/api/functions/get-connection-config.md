---
sidebar_position: 4
---

# getConnectionConfig

## getConnectionConfig(config?)

| Parameter | Type                                                                          | Description                                                     |
|-----------|--------------------------------------------------------------------------------|--------------------------------------------------------------------|
| config    | [`ConnectionConfiguration`](../interfaces/database-connection-params.md) `\| string` | Connection configuration object, or a connection string          |

Returns: [`ConnectionConfiguration`](../interfaces/database-connection-params.md)

Resolves a fully-populated connection configuration by merging, in order: environment variables (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, etc.), the passed `config` (parsed with [`parseConnectionString()`](./parse-connection-string.md) first if it is a string), then `config.connectionString` when an object carries one, parsed the same way so it wins over the fields beside it (see [`connectionString` as a config field](../../connecting/connection-strings.md#connectionstring-as-a-config-field)), and finally `config.host` itself re-parsed as a connection string when it is set (so a `host` containing a full URL or a comma-separated multi-host list is expanded). A `requireSSL` set explicitly survives that last step.

A comma-separated `host` is normalized into a `hosts` array. When `hosts` is set, each entry's `port` falls back to the shared `port`, and the top-level `host`/`port` are set to the first candidate. `user` and `database` default to `'postgres'`, and `host` defaults to `'127.0.0.1'` when still unset after merging.

Throws a `TypeError` when `config` uses another client's name for an option (`url`, `dbname`, `username`, `connect_timeout` and a few more), naming the option this client uses instead; see [Misspelled option names are refused](../../connecting/connection-strings.md#misspelled-option-names-are-refused). A connection string with an unsupported `channel_binding`, `sslnegotiation` or `target_session_attrs` value throws as described for [`parseConnectionString()`](./parse-connection-string.md).
