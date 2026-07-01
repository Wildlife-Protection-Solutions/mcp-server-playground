# mcp-server-playground

A toy [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server backed by a local SQLite database, built to learn the protocol's core primitives — **resources**, **tools**, **transports**, and **schemas** — on a model small enough to hold in your head.

The domain is deliberately simple: wildlife **sightings** and **species**. It's a stripped-down stand-in for a real scenario (a SQL database behind an MCP boundary), with every accidental complexity removed — no auth, no ORM, no deployment.

## Stack

- **Runtime:** TypeScript on Node.js (≥ 20)
- **SDK:** [`@modelcontextprotocol/sdk`](https://www.npmjs.com/package/@modelcontextprotocol/sdk)
- **Database:** SQLite via [`better-sqlite3`](https://www.npmjs.com/package/better-sqlite3)
- **Transport:** Streamable HTTP (Express) — see `src/server.ts`
- **Schema validation:** [`zod`](https://zod.dev)

## Getting started

```bash
npm install      # install dependencies
npm run seed     # create and seed the local SQLite DB
npm run dev      # run the server (tsx, hot dev mode)
```

Then confirm it's alive:

```bash
curl http://localhost:3000/health
# { "ok": true, "transport": "streamable-http" }
```

The MCP endpoint is `POST /mcp` (JSON-RPC). Use the [MCP Inspector](https://github.com/modelcontextprotocol/inspector) as a debugging UI:

```bash
npm run inspect
```

## Scripts

| Script | Description |
|---|---|
| `npm run seed`    | Create and seed the local SQLite DB (`scripts/seed.ts`) |
| `npm run dev`     | Run the server in dev mode via `tsx` |
| `npm run build`   | Compile TypeScript to `dist/` |
| `npm run start`   | Run the compiled server (`dist/server.js`) |
| `npm run inspect` | Launch the MCP Inspector |

## Layout

```
src/
  server.ts      # Express app + Streamable HTTP MCP transport
  db.ts          # SQLite connection and prepared statements
  resources.ts   # MCP resource registrations (read-only data)
  tools.ts       # MCP tool registrations (actions, e.g. search_sightings)
scripts/
  seed.ts        # seeds the SQLite database
snapshots/
  01-stdio/      # earlier stdio-transport snapshot of the project
```

## MCP primitives, briefly

| Primitive | Mental model | Web analogue |
|---|---|---|
| **Resource** | Read-only data the model can pull on demand. Identified by a URI. | A `GET` endpoint |
| **Tool** | A typed action the model can invoke; the model decides when. | A `POST`/`PUT`/`DELETE` endpoint |
| **Prompt** | A reusable templated prompt the user invokes. | A saved query / form preset |

See `ClaudePlan.md` for the full walkthrough and the bridge back to the real ASP.NET / SQL Server scenario this playground was built to prepare for.
