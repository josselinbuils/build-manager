# build-manager

GitHub webhook which automatically deploys docker services.

When a repository listed in `config.json` receives a push on its default
branch, the build manager connects to the host over SSH, rebuilds the
repository's service with docker compose (see
[josselinbuils/docker](https://github.com/josselinbuils/docker)) and recreates
its container. Builds can also be started from the portfolio's terminal through
a WebSocket server (port 9001), where their logs are streamed. It is only for
the owner of the portfolio, once signed in there.

## Configuration

`config.json`, at the repository root (validated against
`src/config.schema.json`):

```json
{
  "hook": { "path": "/webhook", "port": 8090, "secret": "…" },
  "repositories": ["blog", "portfolio"],
  "ssh": { "host": "…", "user": "…", "password": "…" }
}
```

The webhook secret must be the one of the repositories' GitHub webhooks, which
send JSON payloads.

## Development

Requirements: Node.js 26 (see `.nvmrc`), which runs the TypeScript sources
directly, and pnpm (version pinned in `package.json`'s `packageManager`).

| Command         | Description                                |
| --------------- | ------------------------------------------ |
| `pnpm dev`      | Start the server, restarted on changes     |
| `pnpm start`    | Start the server                           |
| `pnpm lint`     | Run oxlint (lint rules and type checking)  |
| `pnpm lint:fix` | Fix what the linters can fix automatically |
| `pnpm test`     | Run the Vitest tests once                  |

## Update

The build manager does not deploy itself. On the host:

```bash
cd /home/ubuntu/docker && docker compose build buildmanager && docker compose up -d buildmanager
```
