---
sidebar_position: 2
slug: /guides/gateway/installing
---

# Installing

:::caution Not in a published release yet
The binaries and images below come with postgrejs 3.18.0, which is not released yet.
:::

Each postgrejs release attaches two programs to its
[GitHub Release](https://github.com/panates/postgrejs/releases): `postgrejs-gateway`, the
gateway, and `postgrejs-agent`, which you need only for [agents](./agents.md). Both are single
files with nothing else to install.

- Linux, x86_64 and arm64: static binaries that run on any distribution
- macOS on Apple silicon
- Windows x86_64, as a `.zip`

Intel Macs have no binary; [build one](#building-from-source) there. A `SHA256SUMS` file beside
the archives lets you check what you downloaded.

## Linux and macOS: install.sh

`install.sh` downloads the binaries, checks them against `SHA256SUMS`, and installs them to
`/usr/local/bin`:

```bash
curl -fsSL https://www.postgrejs.com/gateway/install.sh | sudo sh
```

Options, after `sh -s --`:

- `--version 3.18.0` installs that release instead of the latest.
- `--binary gateway` or `--binary agent` installs only one of the two.
- `--prefix /opt/postgrejs` installs to `/opt/postgrejs/bin`.
- `--systemd` (Linux) also installs the services, described next.

## Running as a systemd service

```bash
curl -fsSL https://www.postgrejs.com/gateway/install.sh | sudo sh -s -- --systemd
```

This adds a `postgrejs` system user, the directory `/etc/postgrejs`, and the services
`postgrejs-gateway` and `postgrejs-agent`. It starts nothing. The gateway's service reads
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
  [Reloading](./configuration.md#reloading-the-configuration)).
- The services restart after a failure, run with a read-only filesystem and no special
  privileges, and the gateway may still listen on a port below 1024.
- For the agent, put its registration key in a file named by `key_file`, with the same owner and
  mode. The agent's service also has the directory `/run/postgrejs-agent` for
  [sign-in without a password](./authentication.md#sign-in-without-a-password).

## Windows

Download the `.zip` from the release page and run `postgrejs-gateway.exe` or
`postgrejs-agent.exe`. Windows has no reload signal: restart the program to apply a changed
configuration file. Renewed certificates are still picked up without a restart.

## Docker

Two images are published for `linux/amd64` and `linux/arm64`, tagged with the version (`3.18.0`)
and `latest`:

- `ghcr.io/panates/postgrejs-gateway`
- `ghcr.io/panates/postgrejs-agent`

Arguments after the image name are the program's flags:

```bash
docker run -p 8080:8080 -p 127.0.0.1:9090:9090 ghcr.io/panates/postgrejs-gateway:3.18.0 \
  --upstream db.internal:5432 --allow-origin https://app.example.com
```

- The gateway image listens on port `8080`, and serves metrics on `9090` (the agent's on `9091`).
  These come from environment variables set in the image (`PGGATEWAY_LISTEN`,
  `PGGATEWAY_METRICS_LISTEN`, `PGAGENT_METRICS_LISTEN`), and an environment variable wins over the
  configuration file. To change them, set the variable with `-e`.
- Keep the metrics port off the internet: publish it to `127.0.0.1`, as above.
- The images are minimal: no shell, a non-root user, and the CA certificates the agent needs.

## Kubernetes

The images have no built-in health check; point the probes at the metrics port:

```yaml
livenessProbe:
  httpGet: { path: /healthz, port: 9090 }
readinessProbe:
  httpGet: { path: /readyz, port: 9090 }
```

Keep connection strings with passwords in a Secret, and give the gateway the mounted file's path
with `url_file` or `monitor_url_file`, or pass the URL as an environment variable from the Secret.
Keep the configuration file itself in a ConfigMap with no passwords in it: a Secret mounted with
the default mode `0644` is readable by everyone, and the gateway refuses a configuration file that
holds a password and is readable by others.

## Building from source

With a Rust toolchain, clone [panates/postgrejs](https://github.com/panates/postgrejs) and run, in
its `gateway` directory:

```bash
cargo build --release
```

The binaries are written to `target/release/`.
