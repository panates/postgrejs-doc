---
sidebar_position: 8
slug: /guides/gateway/security
---

# Security

Read this before you make a gateway reachable from the internet.

## Database exposure

Anyone who can open a WebSocket to the gateway can try to log in to PostgreSQL. PostgreSQL's own
authentication still applies to every connection, but the server is now open to whoever finds the
address.

- Use strong passwords, and roles with only the grants they need.
- Set [limits](./configuration.md#limits). They slow someone guessing passwords down; they do not
  stop them.
- Name the allowed [origins](./configuration.md#allowed-origins). This stops other web pages from
  using your gateway from a visitor's browser, but not a program that is not a browser.

## Unauthenticated logins

If `pg_hba.conf` says `trust` for the address the gateway connects from, or `trust` or `peer` for
the socket an agent uses, anyone could log in through the gateway as any role. The gateway refuses
such logins unless you turn the check off with `--allow-passwordless`, which belongs only on a
private test network. See [Unauthenticated logins](./authentication.md#unauthenticated-logins).

## Browser credentials

A password built into a page is visible to every visitor, so each user should log in with their
own role; see [Per-user roles](./authentication.md#per-user-roles). With
[access tokens](#access-tokens), your app needs no database password at all.

A [token kept in `sessionStorage`](./client-side.md#page-reloads) can be read
by any script in the page.

## Access tokens

An [access token](./authentication.md#access-tokens) lets a user log in without the role's password,
so your app holds no database password at all. The token works for whoever holds it, though, and an
identity provider's tokens travel more freely than passwords do:

- The agent refuses a token's login as a superuser, a role with `REPLICATION` or `BYPASSRLS`, a role
  that can `SET ROLE` to one of those, or a member of `pg_execute_server_program`,
  `pg_read_server_files` or `pg_write_server_files`; see
  [Restricted roles](./authentication.md#restricted-roles).
- Give a token only the roles and databases it needs: `roles` and `databases` for an identity
  provider; for a token the gateway makes, its role, its databases and an `--expires` date.
- A session outlives the token that opened it. To cut a user off,
  [revoke a gateway-issued token](./authentication.md#gateway-issued-tokens), which ends the sessions
  it opened, or end the session itself
  ([Session termination](./configuration.md#session-termination)).
- postgrejs sends a token only to a `ws://` or `wss://` host, the gateway's log never shows it, and
  the access token file holds only its hash.

## Encryption

- Between the browser and the gateway: use `wss://` ([TLS](./configuration.md#tls)). TLS between postgrejs and PostgreSQL is not
  negotiated through the gateway, so the `ssl` options are refused with a gateway address, and SCRAM
  runs without channel binding.
- Between the gateway and PostgreSQL, or an agent and PostgreSQL: protect this leg yourself, with a
  private network or a socket.
- To the state database and monitor URLs: use `sslmode=require`; see
  [State database and monitor URLs](./configuration.md#state-database-and-monitor-urls).
- Keep the [metrics port](./monitoring.md#metrics-and-health-checks) off the internet.
