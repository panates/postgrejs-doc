---
sidebar_position: 9
slug: /guides/gateway/security
---

# Security

:::caution Not in a published release yet
postgrejs-gateway ships with postgrejs 3.18.0, which is not released yet.
:::

Read this before you make a gateway reachable from the internet.

## The database becomes reachable

Anyone who can open a WebSocket to the gateway can try to log in to PostgreSQL. PostgreSQL's own
authentication still applies to every connection, but the server is now open to whoever finds the
address.

- Use strong passwords, and roles with only the grants they need.
- Set [limits](./configuration.md#limits). They slow someone guessing passwords down; they do not
  stop them.
- Name the allowed [origins](./configuration.md#allowed-origins). This stops other web pages from
  using your gateway from a visitor's browser, but not a program that is not a browser.

## A server that trusts the gateway

If `pg_hba.conf` says `trust` for the address the gateway connects from, or `trust` or `peer` for
the socket an agent uses, anyone could log in through the gateway as any role. The gateway refuses
such logins unless you turn the check off with `--allow-passwordless`, which belongs only on a
private test network. See [Logins without any password](./authentication.md#logins-without-any-password).

## Credentials in the browser

A password built into a page is visible to every visitor, so each user should sign in with their
own role; see [Who should log in from a browser](./authentication.md#who-should-log-in-from-a-browser).

A [token kept in `sessionStorage`](./sessions.md#staying-signed-in-across-a-page-reload) can be read
by any script in the page.

## Encryption

- Between the browser and the gateway: use `wss://`. TLS between postgrejs and PostgreSQL is not
  negotiated through the gateway, so the `ssl` options are refused with a gateway address, and SCRAM
  runs without channel binding.
- Between the gateway and PostgreSQL, or an agent and PostgreSQL: protect this leg yourself, with a
  private network or a socket.
- To the state database and monitor URLs: use `sslmode=require`; see
  [TLS to the state database](./sessions.md#tls-to-the-state-database).
- Keep the [metrics port](./monitoring.md#metrics-and-health-checks) off the internet.
