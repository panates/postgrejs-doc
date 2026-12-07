---
sidebar_position: 3
slug: /guides/gateway/configuration
---

# Configuration

:::caution Not in a published release yet
postgrejs-gateway ships with postgrejs 3.18.0, which is not released yet.
:::

Every setting can be given three ways: a command-line flag, an environment variable, or a key in a
TOML configuration file. A flag wins over its variable, a variable over the file, and the file over
the default. That lets an image ship a file and a deployment change one value with a variable. The
[Reference](./reference.md) lists every setting under all three names.

## The configuration file

Pass the file with `--config` (or `PGGATEWAY_CONFIG`). The gateway reads only that file.

```toml
version = 1

[listen]
address = "0.0.0.0:8443"
allow_origins = ["https://app.example.com"]

[listen.tls]
cert = "/etc/postgrejs/cert.pem"
key = "/etc/postgrejs/key.pem"

[[upstream]]
address = "10.0.0.5:5432"
```

- `version = 1` is required.
- A misspelt key is an error, not ignored.
- Check a file without starting anything: `postgrejs-gateway --config gateway.toml --check`
  reports every error in it.
- `postgrejs-gateway --config gateway.toml --print-config` prints the settings in effect, after
  flags and variables, with passwords shown as `***`.

## Allowed origins

A browser always tells the gateway which page it is on. `allow_origins` (`--allow-origin`, repeat
it for each one) names the pages that may connect; a page from any other origin gets `403`.

- Without it, no browser can connect at all.
- `*` allows every page. Use it only in development.
- A program that is not a browser, such as a Node.js script, sends no origin and is let in. Only
  PostgreSQL's own login keeps it out.

## TLS

`[listen.tls]` (`--tls-cert`, `--tls-key`) turns on `wss://`. Give PEM files: the certificate chain
with the gateway's own certificate first, and the private key. Without them the gateway serves
plain `ws://`, which is only for development on your own machine; it warns when it listens on any
other address that way.

The gateway checks both files every minute and serves a renewed certificate from the next
connection on, with no restart. certbot, cert-manager and similar tools can replace the files in
place. While the new certificate and key do not yet match, for example when one of them has been
written and the other not, the gateway logs it and keeps using the old pair. To check more or less
often, set `[certificates] check_interval` (`--certificate-check-interval`).

## Several databases

A single `--upstream` sends every login to one server. To put several servers behind one gateway,
give each an `[[upstream]]` with the database it serves:

```toml
[[upstream]]
database = "accounting"
address = "10.0.0.5:5432"

[[upstream]]
# No database: every database not named by another upstream.
address = "10.0.0.6:5432"
```

- A login goes to the upstream that names its database, and otherwise to the one with no
  `database`.
- A login for a database no upstream serves fails with the error PostgreSQL gives for a database
  that does not exist (`3D000`).
- The application cannot pick a server itself: it only names a database.
- Databases served by an [agent](./agents.md) need no upstream.

## Passwords and secrets

Connection strings, such as the [state database](./sessions.md#running-several-gateways)'s or a
[monitor URL](./sessions.md#locked-and-dropped-roles), can carry a password. Keep them off the
command line, where any user of the machine can read them:

- put them in an environment variable, or
- put the URL in a file of its own and name it with `url_file` or `monitor_url_file`, which is how
  Docker and Kubernetes hand out secrets, or
- write them in the configuration file, which then must not be readable by other users. The
  gateway refuses to start otherwise.

`--help` lists the environment variables but never shows the value of one that holds a URL.

## Reloading the configuration

On `SIGHUP` (`systemctl reload` under systemd) the gateway reads the file again and applies, from
the next connection on:

- the allowed origins,
- the limits and the trusted load balancers,
- the TLS certificates,
- the agents' registration keys,
- the [access token file](./authentication.md#tokens-the-gateway-makes),
- how often roles are checked, and
- the log level.

Any other change is logged as needing a restart and is not applied. A file with errors changes
nothing. Windows has no `SIGHUP`: restart the program there.

## Limits

```toml
[limits]
connections_per_role = 20
handshakes_per_second = 200
handshakes_per_second_per_address = 20
```

There are no limits by default.

- `connections_per_role` caps the connections one role holds open, logins in progress included.
  One more fails with PostgreSQL's "too many connections" error (`53300`) before reaching the
  database. A role is counted separately on each server: `alice` on two servers counts twice.
- `handshakes_per_second` caps new connections per second from everywhere together, and
  `handshakes_per_second_per_address` from one client address. Each allows a burst of that many
  at once. A connection over the limit is dropped right away, before its TLS handshake, and the log
  notes it.
- Each gateway counts on its own: three gateways with `connections_per_role = 20` let a role hold
  up to 60 connections in all.

Limits slow down someone guessing passwords; they do not stop them. See [Security](./security.md).

## Behind a load balancer

Behind a load balancer every connection seems to come from the balancer, so the log and the limit
per address see one address. Name the balancers the gateway may believe about the real client:

```toml
[listen]
trusted_proxies = ["10.0.0.0/8"]
proxy_protocol = true
```

- `trusted_proxies` (`--trusted-proxy`) lists the balancers, as addresses or networks. A
  connection from anywhere else is taken as the client itself.
- With `proxy_protocol` (`--proxy-protocol`), each connection from a trusted balancer must start
  with a PROXY protocol header (version 1 or 2), as HAProxy (`send-proxy-v2`), nginx
  (`proxy_protocol on`) and AWS network load balancers send it. A connection from the balancer without the header is dropped; a header without an
  address, such as the balancer's own health check, is fine.
- Without it, the client's address comes from the `X-Forwarded-For` header. Use this when the
  balancer ends TLS itself and connects to the gateway over `ws://`. A client over its rate then
  gets `429`.

## Logins the server lets in without a password

By default the gateway refuses a login that PostgreSQL lets in without asking for a password, and
the client gets the error of a failed login (`28000`). Through the gateway such a server would let
anyone on the internet in as any role; see [Authentication](./authentication.md#logins-without-any-password).
A test setup on a private network can allow it with `--allow-passwordless`
(`allow_passwordless = true` under `[agents]`); the gateway then warns when it starts.
