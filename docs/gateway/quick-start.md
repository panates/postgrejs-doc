---
sidebar_position: 1.5
slug: /guides/gateway/quick-start
---

# Quick start

:::caution Not in a published release yet
postgrejs-gateway ships with postgrejs 3.18.0, which is not released yet.
:::

This runs one gateway in front of one database and connects a page to it.

1. [Install](./installing.md) `postgrejs-gateway`.
2. Start it with a TLS certificate, the database's address and your page's origin:

   ```bash
   postgrejs-gateway --listen 0.0.0.0:8443 --upstream 10.0.0.5:5432 \
     --tls-cert cert.pem --tls-key key.pem \
     --allow-origin https://app.example.com
   ```

3. Connect from the page with the gateway's address as the host. Each user signs in with their own
   PostgreSQL role:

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
