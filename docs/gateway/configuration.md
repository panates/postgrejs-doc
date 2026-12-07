---
sidebar_position: 3
slug: /guides/gateway/configuration
---

# Configuration

Every setting can be given three ways: a command-line flag, an environment variable, or a key in a
TOML configuration file. A flag wins over its variable, a variable over the file, and the file over
the default. That lets an image ship a file and a deployment change one value with a variable. The
[Reference](./reference.md) lists every setting under all three names.

## Configuration file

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

### Listener certificates

`[listen.tls]` (`--tls-cert`, `--tls-key`) turns on `wss://`. Give PEM files: the certificate chain
with the gateway's own certificate first, and the private key. Without them the gateway serves
plain `ws://`, which is only for development on your own machine; it warns when it listens on any
other address that way.

The gateway checks both files every minute and serves a renewed certificate from the next
connection on, with no restart. certbot, cert-manager and similar tools can replace the files in
place. While the new certificate and key do not yet match, for example when one of them has been
written and the other not, the gateway logs it and keeps using the old pair. To check more or less
often, set `[certificates] check_interval` (`--certificate-check-interval`).

The [agents' port](./agents.md#1-agent-port) takes a certificate and key of its own, under
`[agents.tls]`.

### State database and monitor URLs

The connections to the state database and to monitor URLs follow the URL's `sslmode`:

- `disable` never uses TLS.
- `prefer`, the default, uses TLS when the server offers it, and checks the server's certificate
  only when you give a CA file (`--state-ca-file`, `--monitor-ca-file`).
- `require` always uses TLS and always checks the certificate and the host name, against the
  system's certificates or the CA file.

Use `sslmode=require` for any URL that crosses a network you do not control. Over TLS, a SCRAM
login is also bound to the server's certificate when the server supports it;
`channel_binding=require` makes the login fail otherwise, and `channel_binding=disable` is needed
when a TLS proxy sits between the gateway and PostgreSQL.

## Multiple databases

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

Connection strings, such as the [state database](#state-database)'s or a
[monitor URL](#locked-and-dropped-roles), can carry a password. Keep them off the
command line, where any user of the machine can read them:

- put them in an environment variable, or
- put the URL in a file of its own and name it with `url_file` or `monitor_url_file`, which is how
  Docker and Kubernetes hand out secrets, or
- write them in the configuration file, which then must not be readable by other users. The
  gateway refuses to start otherwise.

`--help` lists the environment variables but never shows the value of one that holds a URL.

## Configuration reload

On `SIGHUP` (`systemctl reload` under systemd) the gateway reads the file again and applies, from
the next connection on:

- the allowed origins,
- the limits and the trusted load balancers,
- the TLS certificates,
- the agents' registration keys,
- the [access token file](./authentication.md#gateway-issued-tokens),
- how often roles are checked, and
- the log level.

Any other change is logged as needing a restart and is not applied. A file with errors changes
nothing. Windows has no `SIGHUP`: there the [Windows service](./installing.md#windows-services)
reloads on `sc.exe control postgrejs-gateway paramchange`. A gateway started at a prompt on
Windows still picks up renewed certificates, but needs a restart for other changes.

## Limits

```toml
[limits]
connections = 10000
connections_per_address = 256
connections_per_role = 20
handshakes_per_second = 200
handshakes_per_second_per_address = 20
```

`connections` and `connections_per_address` default to the values shown; the others have no limit
by default.

- `connections` caps the connections the gateway holds open in all, and `connections_per_address`
  those from one client address. A connection holds its place from the moment it is accepted until
  it closes. That includes a socket that connects and sends nothing, for the 30 seconds the gateway
  waits for its request, and a client that went away without closing, for the minute and a half TCP
  keepalive takes to notice. One more is dropped as soon as it is accepted, and the log notes it
  (`connections_limited`) once for each run of dropped connections. Without a cap, one host could
  open sockets until the gateway had no file descriptor left, and then nobody could connect.
- A relayed connection takes two file descriptors, so keep `connections` well under half the
  gateway's descriptor limit. The [systemd unit](./installing.md#systemd-service) sets 65536.
- Raise `connections_per_address` when many clients share one address the gateway cannot see past,
  such as a NAT gateway or a load balancer that is not [trusted](#load-balancers) to name the
  client.
- `connections_per_role` caps the connections one role holds open, logins in progress included.
  One more fails with PostgreSQL's "too many connections" error (`53300`) before reaching the
  database. A role is counted separately on each server: `alice` on two servers counts twice.
- `handshakes_per_second` caps new connections per second from everywhere together, and
  `handshakes_per_second_per_address` from one client address. Each allows a burst of that many
  at once. A connection over the limit is dropped right away, before its TLS handshake, and the log
  notes it.
- Each gateway counts on its own: three gateways with `connections_per_role = 20` let a role hold
  up to 60 connections in all.
- A [reload](#configuration-reload) applies a change to any of them from the next connection on.
  Connections already open stay open, even over a lowered cap.

Limits slow down someone guessing passwords; they do not stop them. See [Security](./security.md).

## Sessions

A [session](./client-side.md) keeps a user's connections together. These settings decide how long
it lasts and how it ends.

### Session lifetime

| Setting | Default | Meaning |
|---|---|---|
| `--session-idle` | `30m` | A session ends this long after its last connection closed. |
| `--session-lifetime` | `12h` | A session ends this long after its login, connections open or not. |
| `--token-lifetime` | `10m` | How long one token is accepted. |
| `--token-renewal` | `6m` | How often an open connection receives a fresh token. Shorter than the token lifetime. |

Durations take `s`, `m` or `h`. In the configuration file they go under `[sessions]` as `idle`,
`lifetime`, `token_lifetime` and `token_renewal`.

### Session termination

With a [state database](#state-database), ending a user's sessions is one SQL statement. It closes every connection of
those sessions on every gateway:

```sql
delete from gateway.sessions where role = 'alice';
```

Changing a role's password does not end its sessions. If you change a password and want the old
sessions gone, delete them as above.

### Locked and dropped roles

A role locked in PostgreSQL (`NOLOGIN`, past its `VALID UNTIL`, or dropped) keeps its open
connections unless the gateway is told to watch for it. Give it a **monitor URL**, a connection to
the database it relays to as any role:

```toml
[[upstream]]
address = "10.0.0.5:5432"
monitor_url_file = "/run/secrets/monitor-url"
```

The gateway then checks the roles every minute (`--monitor-interval`) and ends the sessions of
roles that can no longer log in. Any role works, since every role can read `pg_roles`. With several
upstreams, give each its own `monitor_url`. Databases behind an [agent](./agents.md) need none: the
agent checks for the gateway.

## Multiple gateways

### State database

By default a gateway keeps sessions in its own memory and says so when it starts. Then run only one
instance: another one would not know its sessions, and a restart ends them all.

To run several gateways, for example behind a load balancer, give them a shared **state
database** with `--state-url`:

```toml
[state]
url_file = "/run/secrets/gateway-state-url"
```

- Use a database of its own, never the one the gateway relays to. It may live on the same server.
- The gateway creates its tables there when it starts.
- A token from one gateway then works on every other.
- The connection takes TLS from the URL's `sslmode`; see
  [State database and monitor URLs](#state-database-and-monitor-urls).

### Load balancers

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
  balancer ends TLS itself and connects to the gateway over `ws://`. A client over its rate or its cap
  then gets `429`.

### Agents across gateways

With several gateways sharing a [state database](#state-database), an agent
keeps a tunnel to each of them:

- Give each gateway the address agents can reach it at directly, with
  `--agents-advertise 10.0.1.7:9443`.
- Point the agent at one name, for example a load balancer, with `--gateway`. The agent learns the
  other gateways from the first one and connects to each directly.
- Every gateway must present a certificate for that one name.
- A gateway that is shutting down tells its agents first and sends them no new logins.
