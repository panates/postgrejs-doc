---
sidebar_position: 2
slug: /guides/gateway/installing
---

# Installing

The gateway is versioned apart from the npm packages, from 1.0.0 on. Each gateway release is a
[GitHub Release](https://github.com/panates/postgrejs/releases) of its own, tagged
`gateway-v1.0.0` and so on, and attaches two programs: `postgrejs-gateway`, the gateway, and
`postgrejs-agent`, which you need only for [agents](./agents.md). Both are single files with
nothing else to install.

- Linux, x86_64 and arm64: static binaries that run on any distribution
- macOS on Apple silicon
- Windows x86_64, as a `.zip`

Intel Macs have no binary; [build one](#source-build) there. A `SHA256SUMS` file beside
the archives lets you check what you downloaded.

## Linux and macOS

`install.sh` downloads the binaries, checks them against `SHA256SUMS`, and installs them to
`/usr/local/bin`:

```bash
curl -fsSL https://www.postgrejs.com/gateway/install.sh | sudo sh
```

Options, after `sh -s --`:

- `--version 1.1.0` installs that release instead of the latest. `gateway-v1.1.0` works too.
- `--binary gateway` or `--binary agent` installs only one of the two. The default is both.
- `--prefix /opt/postgrejs` installs to `/opt/postgrejs/bin`, and the services run them from
  there.
- `--systemd` (Linux) also installs the services, described next.

### systemd service

```bash
curl -fsSL https://www.postgrejs.com/gateway/install.sh | sudo sh -s -- --systemd
```

This adds a `postgrejs` system user and the directory `/etc/postgrejs`, owned by root and readable
by the group, and installs `postgrejs-gateway.service` and `postgrejs-agent.service` to
`/etc/systemd/system`. It starts nothing. The services run as `postgrejs`. The gateway's service reads
`/etc/postgrejs/gateway.toml` and the agent's `/etc/postgrejs/agent.toml`; see
[Configuration](./configuration.md) for what goes in the file.

Write the configuration file, give it to the `postgrejs` user, and start the service:

```bash
sudo chown postgrejs: /etc/postgrejs/gateway.toml
```

```bash
sudo chmod 600 /etc/postgrejs/gateway.toml
```

```bash
sudo systemctl enable --now postgrejs-gateway
```

- A file that holds a password must belong to `postgrejs` and have mode `600`; the programs refuse
  one that other users can read.
- `systemctl reload postgrejs-gateway` applies most changes without a restart (see
  [Configuration reload](./configuration.md#configuration-reload)).
- The services restart after a failure, run with a read-only filesystem and no special
  privileges, and the gateway may still listen on a port below 1024. The gateway's open-file
  limit is 65536, two for each relayed connection.
- For the agent, put its registration key in a file named by `key_file`, with the same owner and
  mode, not in `PGAGENT_KEY`: a reload reads the key file again, but a service's environment stays
  as it was at start. The agent's service also has the directory `/run/postgrejs-agent` for the
  validator socket of [session tickets](./authentication.md#session-tickets).

## Windows

`install.ps1` downloads the `.zip` archives for x86_64, checks them against `SHA256SUMS`, and
installs them to `C:\Program Files\postgrejs`. Windows on Arm runs the x86_64 build emulated. In a
PowerShell started as an administrator:

```powershell
& ([scriptblock]::Create((Invoke-RestMethod https://raw.githubusercontent.com/panates/postgrejs/main/gateway/install.ps1))) -Service
```

Options:

- `-Version 1.1.0`, `-Binary gateway` or `-Binary agent`, and `-Prefix D:\postgrejs` work as the
  [Linux options](#linux-and-macos) do.
- `-Service` also registers the services, described next. Leave it out to install only the
  programs.

Running the script again installs another release over the first and keeps the services and
their files. A running service keeps the old program until it restarts:
`Restart-Service postgrejs-gateway`.

### Windows services

`-Service` registers `postgrejs-gateway` and `postgrejs-agent` with the Service Control Manager.
Each runs as a virtual account of its own, `NT SERVICE\postgrejs-gateway` and
`NT SERVICE\postgrejs-agent`, starts after boot (delayed), and is restarted 2 seconds after it
fails. The gateway's service reads `%ProgramData%\postgrejs\gateway.toml` and the agent's
`%ProgramData%\postgrejs\agent.toml`; [Logs](./monitoring.md#logs) says where they write. The
script starts nothing. Write the configuration file, then start the service:

```powershell
notepad C:\ProgramData\postgrejs\gateway.toml
```

```powershell
Start-Service postgrejs-gateway
```

- `sc.exe control postgrejs-gateway paramchange` reads the file and the certificates again, as
  `systemctl reload` does on Linux.
- `%ProgramData%\postgrejs` is open to SYSTEM and the Administrators, and the two service
  accounts may read it; they may write only in `logs`. The programs do not check a file's
  permissions on Windows as they do on Linux, so this directory is what keeps a password private.
  Keep configuration files with passwords, the agent's `key_file` and TLS keys in it.
- A service that cannot start, because its file has an error for instance, stops with the
  service-specific error 1, which the System event log records. Its own log says what was wrong.
- The programs take `--service` from the Service Control Manager only; given at a prompt, it
  stops with an error.

Windows Firewall keeps other machines off the gateway's port until a rule lets them in. The agent
only connects out and needs none. For a gateway on port 443:

```powershell
New-NetFirewallRule -DisplayName postgrejs-gateway -Direction Inbound -Action Allow -Protocol TCP -LocalPort 443 -Program "C:\Program Files\postgrejs\postgrejs-gateway.exe"
```

## Docker

Each gateway release pushes two images to Docker Hub for `linux/amd64` and `linux/arm64`, tagged
with the version (`1.1.0`, without `gateway-v`) and `latest`:

- `panates/postgrejs-gateway`
- `panates/postgrejs-agent`

Arguments after the image name are the program's flags:

```bash
docker run -p 8080:8080 -p 127.0.0.1:9090:9090 panates/postgrejs-gateway:1.1.0 \
  --upstream db.internal:5432 --allow-origin https://app.example.com
```

- The gateway image listens on port `8080`, and serves metrics on `9090` (the agent's on `9091`).
  These come from environment variables set in the image (`PGGATEWAY_LISTEN`,
  `PGGATEWAY_METRICS_LISTEN`, `PGAGENT_METRICS_LISTEN`), and an environment variable wins over the
  configuration file. To change them, set the variable with `-e`.
- Keep the metrics port off the internet: publish it to `127.0.0.1`, as above.
- The images hold the same programs as the release, on `gcr.io/distroless/static-debian12:nonroot`:
  no shell, user id 65532, and the CA certificates the agent checks the gateway's certificate
  against.

## Kubernetes

The images have no `HEALTHCHECK`, since they have no `curl` to run one with. Point the probes at
the metrics port:

```yaml
livenessProbe:
  httpGet: { path: /healthz, port: 9090 }
readinessProbe:
  httpGet: { path: /readyz, port: 9090 }
```

Keep connection strings with passwords in a Secret, and give the gateway the mounted file's path
with `url_file` or `monitor_url_file`, or pass the URL as `PGGATEWAY_STATE_URL` from the Secret.
The gateway reads such a file whatever its mode.
Keep the configuration file itself in a ConfigMap with no passwords in it: a Secret mounted with
the default mode `0644` is readable by everyone, and the gateway refuses a configuration file that
holds a password and is readable by others.

## PostgreSQL extension

`postgrejs_agent` is a PostgreSQL extension that runs the [agent](./agents.md) inside the database
server, as a background worker, instead of as the separate `postgrejs-agent` program. It does the
same job: it lets the gateway reach a database that accepts no connections from outside.
PostgreSQL starts and stops it with the server, so there is no service to install. When to choose
it over the program is under [Agent inside PostgreSQL](./agents.md#agent-inside-postgresql).

It is built for PostgreSQL 18 and 19 on Linux and downloaded apart from the two programs.

Each gateway release attaches the extension for Linux `x86_64` and `aarch64`, with a `.sha256` file
to check each archive against. Take the one for your server's major version:

- PostgreSQL 18: `postgrejs_agent-<version>-pg18-<arch>-linux-gnu.tar.gz`
- PostgreSQL 19: `postgrejs_agent-<version>-pg19-<arch>-linux-gnu.tar.gz`

Copy `postgrejs_agent.so` into the directory `pg_config --pkglibdir` prints.

To build it yourself, install Rust, libclang and your server's headers (`libclang-dev`, `clang` and
`postgresql-server-dev-18` or `postgresql-server-dev-19` on Debian and Ubuntu), then run, in the
`gateway` directory of [panates/postgrejs](https://github.com/panates/postgrejs), for PostgreSQL 18:

```bash
PGRX_PG_CONFIG_PATH=/usr/lib/postgresql/18/bin/pg_config \
  cargo build --release --locked -p postgrejs-agent-extension
```

For PostgreSQL 19:

```bash
PGRX_PG_CONFIG_PATH=/usr/lib/postgresql/19/bin/pg_config \
  cargo build --release --locked -p postgrejs-agent-extension \
  --no-default-features --features pg19
```

Either one writes `target/release/libpostgrejs_agent.so`; install it as `postgrejs_agent.so`.

## Source build

With a Rust toolchain, clone [panates/postgrejs](https://github.com/panates/postgrejs) and run, in
its `gateway` directory:

```bash
cargo build --release
```

The binaries are written to `target/release/`.

## First run

This runs one gateway in front of one database and connects your app to it. Start the gateway
with a TLS certificate, the database's address and your page's origin:

```bash
postgrejs-gateway --listen 0.0.0.0:8443 --upstream 10.0.0.5:5432 \
  --tls-cert cert.pem --tls-key key.pem \
  --allow-origin https://app.example.com
```

Then connect from your app with the gateway's address as the host. Each user logs in with their
own PostgreSQL role:

```ts
import { Connection } from 'postgrejs';

const db = new Connection({
  host: 'wss://gateway.example.com:8443',
  user: 'alice',
  password,
  database: 'shop',
});
await db.connect();
```

Before you open it to the internet, read [Security](./security.md). To keep settings in a file
instead of flags, see [Configuration](./configuration.md).
