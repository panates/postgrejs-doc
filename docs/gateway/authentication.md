---
sidebar_position: 4
slug: /guides/gateway/authentication
---

# Authentication

## Overview

The gateway has no users of its own. Each user logs in with their own PostgreSQL role, and
PostgreSQL checks the password as it does for any client: the login messages pass through the
gateway unchanged, with the method `pg_hba.conf` picks for the address the gateway or the agent
connects from. Through an agent that method must be SCRAM; [Login methods](./agents.md#login-methods)
says why.

A login is needed for every connection, not only the first one. After the first login the gateway
opens a [session](./client-side.md), and the other connections of a pool, a reconnect and, if the
token is kept, a reloaded page join it, but each of them still answers PostgreSQL's password
request. So your app needs the password for as long as it opens connections, unless the database
is set up for [session tickets](#session-tickets).

On PostgreSQL 18 and 19, the first login can also do without the password: your app presents an
[access token](#access-tokens) instead, made by the gateway or issued by your
identity provider.

SCRAM logins work as usual, but without channel binding, because TLS ends at the gateway.

## Database credentials

### Per-user roles

A password built into a page is visible to every visitor. A browser connection fits when each user
logs in with their own PostgreSQL role, and grants and row-level security decide what they may
see. It does not fit a shared application role: keep those queries on a server.

### On-demand passwords

`password` can be a function. postgrejs calls it only when the server actually asks for a
password, so the application can ask the user, or read the password from wherever it keeps it, at
that moment:

```ts
const db = new Pool({
  host: 'wss://gateway.example.com',
  user: 'alice',
  password: () => askForPassword(),
});
```

With [session tickets](#session-tickets) working, the function is called only
for the first login of a session and after the session has ended, so the application need not keep
the password in memory at all.

## Session tickets

On PostgreSQL 18 and 19, with the database behind an [agent](./agents.md), the later logins of a session
can skip the password: after the first login, connections log in with the session alone.

### Ticket flow

From version 18 on, PostgreSQL can accept a login with a token (`oauth` authentication) and ask a **validator
module** whether the token is good.

1. The first login of a session uses the password, as always.
2. For each later login, the gateway issues a one-time ticket, valid for 30 seconds, and passes it
   to PostgreSQL through the agent.
3. The validator module asks the agent whether the ticket is good for that role and database, and
   PostgreSQL lets the login in.

Nothing changes in the browser. If a token login fails for any reason, for example the module is
not loaded or the agent was restarted, the gateway logs a warning and logs in again the usual way,
with the password.

### Setup

These steps use the `postgrejs-agent` program. If the agent runs inside PostgreSQL, follow
[Extension setup](#extension-setup) instead: it needs no module of its own and no socket.

#### 1. Token route in pg_hba.conf

`pg_hba.conf` picks the login method by how a connection arrives, so token logins need a route of
their own, for example the Unix socket, while everything else stays on TCP:

```
# TYPE  DATABASE  USER  ADDRESS        METHOD
local   all       all                  oauth issuer="https://gateway.example.com" scope="postgrejs" validator=postgrejs_gateway delegate_ident_mapping=1
host    all       all   127.0.0.1/32   scram-sha-256
```

- PostgreSQL requires `issuer` and `scope`, but shows them only to a client whose token it
  refuses, so the values are up to you.
- `delegate_ident_mapping=1` lets the module decide which role the login becomes.
- Whoever can reach this route can only present tickets, which are useless without the agent.

#### 2. Validator module

Each gateway release attaches the module, `postgrejs_gateway`, for PostgreSQL 18 and 19 on Linux
`x86_64` and `aarch64`, each with a `.sha256` file to check it against. Take the archive for your
server's major version:

- PostgreSQL 18: `postgrejs_gateway-<version>-pg18-<arch>-linux-gnu.tar.gz`
- PostgreSQL 19: `postgrejs_gateway-<version>-pg19-<arch>-linux-gnu.tar.gz`

Copy `postgrejs_gateway.so` into the directory `pg_config --pkglibdir` prints.

To build it yourself, install your server's headers, OpenSSL and Kerberos
(`postgresql-server-dev-18` or `postgresql-server-dev-19`, `libssl-dev` and `libkrb5-dev` on Debian
and Ubuntu), then run, in the `gateway/validator` directory of
[panates/postgrejs](https://github.com/panates/postgrejs), with your server's `pg_config`:

```bash
make PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config
```

```bash
sudo make install PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config
```

#### 3. Server configuration

Add to `postgresql.conf` and reload the server; no restart is needed:

```
oauth_validator_libraries = 'postgrejs_gateway'
postgrejs_gateway.agent_socket = '/run/postgrejs-agent/validator.sock'
postgrejs_gateway.agent_uid = 998
```

The module believes an answer at the socket only from a process of the OS user `agent_uid` names;
`id -u postgrejs` prints it for the user the [install script](./installing.md#systemd-service)
creates. Without `agent_uid`, it believes only the server's own user. Otherwise anyone who took the
socket's path while the agent was stopped could let any ticket in. Keep the socket out of `/tmp` all
the same.

#### 4. Agent options

```bash
PGAGENT_KEY=pgak_... postgrejs-agent --gateway wss://gateway.example.com:9443 \
  --backend-address 127.0.0.1:5432 --backend-token-socket /var/run/postgresql \
  --validator-socket /run/postgrejs-agent/validator.sock \
  --validator-group 120 --validator-uid 113 \
  --database shop --monitor-url postgres://monitor@127.0.0.1/shop
```

- `--backend-token-socket` is the token route's socket directory, or
  `--backend-token-address host:port`.
- `--validator-socket` is where the agent waits for the module's questions. It replaces a socket a
  stopped agent left there, and refuses to start if anything else is in the way.
- When PostgreSQL runs as a different OS user than the agent, give a group both users belong to
  with `--validator-group`, which gives the socket mode `0660`, and PostgreSQL's user id with
  `--validator-uid`. `id -g postgres` and `id -u postgres` print them. Without them, only the
  agent's own user can use the socket. The agent checks the user behind every connection to the
  socket and answers only its own and that one.
- In the agent's configuration file these are `token_socket` or `token_address` under
  `[backend]`, and `socket`, `group` and `uid` under `[validator]`.

#### 5. Verification

When it starts, the agent tries a token login and logs `token logins go through ...` when it
succeeds. If the route asks for something else, the agent logs a warning and works without token
logins.

A token login shows up in PostgreSQL's `log_connections`, and `system_user` reads
`oauth:postgrejs-gateway:<session>` in it. A refused ticket is logged by PostgreSQL with the reason.

### Extension setup

With the [agent inside PostgreSQL](./agents.md#agent-inside-postgresql), session tickets need no
separate module and no socket: the extension brings its own validator. So name the extension as the validator, both in `pg_hba.conf` and in `postgresql.conf`:

```
# TYPE  DATABASE  USER  ADDRESS        METHOD
local   all       all                  oauth issuer="https://gateway.example.com" scope="postgrejs" validator=postgrejs_agent delegate_ident_mapping=1
host    all       all   127.0.0.1/32   scram-sha-256
```

```
oauth_validator_libraries = 'postgrejs_agent'
postgrejs_agent.token_socket = '/var/run/postgresql'
postgrejs_agent.backend_address = '127.0.0.1:5432'
```

[Token route in pg_hba.conf](#1-token-route-in-pg_hbaconf) explains the `pg_hba.conf` line.

## Access tokens

The first login of a session normally answers PostgreSQL's password request, so your app needs the
role's password. With an access token it does not. Your app presents the token, the gateway checks
it and finds the role, and the login goes through the agent's
[token route](#session-tickets), where PostgreSQL lets it in as that role. No password
is asked for or sent.

From then on the session is like any other: its other connections join it, and it ends the same
ways. It does not end when the access token expires.

Access tokens need the same setup as [session tickets](#setup):
PostgreSQL 18 or 19 behind an agent that takes token logins. A login with an access token to a database
that no such agent serves is refused with `28000`, as is any token the gateway does not accept.
The gateway's log says why, and never shows the token. A login that names no database goes to the
database named like the token's role, as PostgreSQL's own default does.

The token comes from the gateway itself or from your identity provider.

### Gateway-issued tokens

For a kiosk, an internal tool or a script, with no identity provider:

```bash
postgrejs-gateway access-token kiosk shop accounting --expires 90d
```

This prints the token (`pgat_` and 43 more characters), and then a line that admits it. The token
goes to the application. The line goes into the access token file, which `--access-tokens-file`
names (`tokens_file` under `[access]` in the configuration file):

```
# sha256 of the token                                              role   databases        expires
5c1e7a...9d  kiosk  shop,accounting  2027-03-07
```

- The file holds only a hash of the token, so it gives nothing away if it leaks.
- The databases are separated by commas, or `*` for every database.
- `--expires` takes a number of days, such as `90d`, or the last day the token works, such as
  `2027-03-07` (UTC). Without it the token does not expire.

To revoke a token, delete its line and [reload](./configuration.md#configuration-reload)
the gateway. The gateway ends the sessions that were opened with that token. With several
gateways, each needs the same file, and each ends only the sessions it opened itself.

### Identity provider tokens

When the application already signs its users in with OpenID Connect (Keycloak, Auth0, Entra ID or
any provider that publishes its keys), the access token the application holds can log in to the
database directly. Add an `[[access.oidc]]` block to the configuration file for each issuer:

```toml
[[access.oidc]]
issuer = "https://login.example.com/realms/shop"
audience = "postgrejs"
role_claim = "pg_role"
roles = ["shop_*"]
databases = ["shop"]
```

- `issuer` must be an `https://` address. The token's `iss` claim picks the block; a token from any
  other issuer is refused.
- `audience` must appear in the token's `aud` claim. `exp` and `nbf` are checked with a minute of
  leeway.
- `role_claim` names the claim that holds the role, `sub` when it is left out. The role must match
  one of `roles`, which takes exact names and `*` patterns. If your users' names are not role
  names, add a claim for this in the provider: Keycloak does it with a mapper, Auth0 with an
  action.
- `databases` lists the databases a token may log in to, or `["*"]` for every database.
- `ca_file` names the certificates to check the issuer's against, when the system's are not the
  right ones. In a container image with no certificates of its own, it is required.

The gateway reads the issuer's signing keys when it starts, keeps them in memory, and fetches them
again every hour, or sooner when a token is signed with a key it does not know. Tokens signed with
`RS256`, `ES256` or `EdDSA` are accepted. A change to `[[access.oidc]]` takes effect when the
gateway restarts, not on a reload.

### Restricted roles

An access token works for whoever holds it, and an identity provider's tokens are passed around
more freely than database passwords. So the agent refuses an access token's login, with `28000`,
when its role:

- is a superuser, or has `REPLICATION` or `BYPASSRLS`;
- can `SET ROLE` to a role that is or has one of those;
- is a member of `pg_execute_server_program`, `pg_read_server_files` or `pg_write_server_files`.

The agent checks this through its monitor URL at every such login, and refuses the login if it
cannot check. Every agent from gateway 1.0.0 on makes this check, and the gateway sends access
token logins only to an agent that says it does. A role that needs one of those attributes logs in with its password. The check runs
only when the token logs in: a role made a superuser later keeps the session it already has until
that session ends.

### Client configuration

`accessToken` takes the token, or a function that returns one:

```ts
const db = new Pool({
  host: 'wss://gateway.example.com',
  database: 'shop',
  accessToken: () => auth.getAccessToken(),
});
```

- postgrejs calls the function only when it has no session to join: at the first login, and after
  the session has ended. A connection that joins the session does not call it. That makes the
  function the place to refresh an identity provider's token, which lasts minutes while a session
  lasts hours.
- `user` can be left out; the gateway uses the token's role. A `user` that names another role is
  refused with `28000`. With `accessToken` set, `PGUSER` is not read and `user` has no `postgres`
  default. `password` is not needed.
- postgrejs sends the token only to a `ws://` or `wss://` host; `connect()` throws with any other,
  so the token never reaches a PostgreSQL server directly.

## Unauthenticated logins

If `pg_hba.conf` says `trust` for the address the gateway connects from, or `trust` or `peer` for
the socket an agent uses, as many container images do, anyone could log in through the gateway as
any role, without a password.

The gateway guards against this: when PostgreSQL lets a login in without asking for anything, the
gateway refuses it, and the client gets the error of a failed login (`28000`). An agent warns when
it starts if its server lets the monitor URL's role in without a password. Only on a private test
network should you turn the check off, with `--allow-passwordless` (`allow_passwordless = true`
under `[agents]`); the gateway then warns when it starts.
