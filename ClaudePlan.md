# Toy MCP Server Walkthrough — Plan

## Context

You're a game-dev-turned-web-dev who has been asked to build an MCP server in front of an existing ASP.NET + SQL Server site. Before tackling the real one, you want a toy you can fully understand on a local SQLite DB. This plan is that walkthrough: a step-by-step build of a minimal but realistic MCP server in TypeScript that exposes a small SQL database to an MCP client (Claude Desktop and Claude Code), so you internalize the protocol's primitives — **resources**, **tools**, **transports**, **schemas** — on a model small enough to hold in your head.

The toy is intentionally close in shape to your eventual task (a SQL DB behind an MCP boundary), but stripped of every accidental complexity (no auth, no network transport, no ORM, no deployment). The final step bridges back to your real ASP.NET / SQL Server scenario and calls out what changes.

## Approach Overview

- **Language/runtime:** TypeScript on Node.js (≥ 20), using the official `@modelcontextprotocol/sdk`.
- **Database:** SQLite via `better-sqlite3` — zero-install, synchronous API, SQL syntax overlaps heavily with SQL Server T-SQL.
- **Domain:** wildlife sightings (`species`, `sightings`) — small, intuitive, and relevant to your day job. Trivially swappable.
- **Transport:** stdio (the MCP server runs as a subprocess of the client). This is the local-dev default. We'll discuss the HTTP transport at the end since that's likely what your real ASP.NET server will use.
- **Clients:** Claude Desktop *and* Claude Code, plus the **MCP Inspector** (`npx @modelcontextprotocol/inspector`) as the primary debugging UI.
- **Schema validation:** `zod` (the SDK's idiomatic choice).

## Mental model first (Step 0 — read before coding)

MCP is an open client/server protocol that lets any MCP-compatible LLM client (Claude Desktop, Claude Code, IDE plugins, etc.) talk to any MCP-compatible server in a uniform way. Before MCP, every integration was bespoke: each app shipped its own custom tool definitions, retrieval glue, and auth handling. MCP standardizes the wire format, so a server you write once can be consumed by every compatible client.

Three primitives matter at first:

| Primitive | Mental model | Web analogue |
|---|---|---|
| **Resource** | Read-only data the model can pull on demand or subscribe to. Identified by a URI. | A `GET` endpoint returning a document. |
| **Tool** | An action the model can invoke, with a typed input schema. The model decides when. | A `POST`/`PUT`/`DELETE` endpoint, but described to the model so it can choose. |
| **Prompt** | A reusable templated prompt the user (not the model) can invoke. | A saved query / form preset. |

Two transports matter:

- **stdio** — the client launches your server as a child process and they talk over stdin/stdout. Simplest. Local only.
- **Streamable HTTP** — your server is a long-running web service. Required for hosted/remote deployments (your real ASP.NET case).

Mental flow of one tool call: user prompts client → client sends the tool list to the model → model decides to call `add_sighting` with arguments → client invokes the tool over stdio → your server runs SQL → returns a result → client feeds result back to model → model writes the user-facing answer.

## Files we'll create

```
MCPServerPlayground/
├── package.json
├── tsconfig.json
├── .gitignore
├── README.md
├── data/
│   └── playground.db          (generated)
├── scripts/
│   └── seed.ts                (creates schema + seed data)
└── src/
    ├── db.ts                  (sqlite handle, prepared statements)
    ├── resources.ts           (resource registrations)
    ├── tools.ts               (tool registrations + zod schemas)
    └── server.ts              (entrypoint: wires everything to stdio)
```

## Step 1 — Project setup

Inside `C:\Users\Jacob WPS\wkspaces\MCPServerPlayground`:

1. `npm init -y`
2. Install runtime deps: `npm i @modelcontextprotocol/sdk better-sqlite3 zod`
3. Install dev deps: `npm i -D typescript tsx @types/node @types/better-sqlite3`
4. `npx tsc --init` — then in `tsconfig.json` set `"module": "NodeNext"`, `"moduleResolution": "NodeNext"`, `"target": "ES2022"`, `"outDir": "dist"`, `"rootDir": "src"`, `"strict": true`.
5. In `package.json` add `"type": "module"` and scripts:
   - `"seed": "tsx scripts/seed.ts"`
   - `"dev": "tsx src/server.ts"`
   - `"build": "tsc"`
   - `"start": "node dist/server.js"`
6. `.gitignore`: `node_modules/`, `dist/`, `data/*.db`.

## Step 2 — Local SQLite DB + seed (`scripts/seed.ts`, `src/db.ts`)

Schema (mirrors the kind of normalized layout you'd see in SQL Server):

```sql
CREATE TABLE species (
  id INTEGER PRIMARY KEY,
  common_name TEXT NOT NULL,
  scientific_name TEXT NOT NULL UNIQUE,
  conservation_status TEXT CHECK(conservation_status IN
    ('LC','NT','VU','EN','CR','EW','EX'))
);

CREATE TABLE sightings (
  id INTEGER PRIMARY KEY,
  species_id INTEGER NOT NULL REFERENCES species(id),
  location TEXT NOT NULL,
  observed_at TEXT NOT NULL,           -- ISO 8601
  observer TEXT,
  notes TEXT
);

CREATE INDEX idx_sightings_species ON sightings(species_id);
CREATE INDEX idx_sightings_observed_at ON sightings(observed_at);
```

Seed ~5 species and ~15 sightings so queries return interesting data.

`src/db.ts` opens `data/playground.db` once and exports a singleton `Database` plus a few prepared statements (`listSpecies`, `findSpeciesById`, `searchSightings`, `insertSighting`).

**Run it:** `npm run seed` — confirms the DB exists and is queryable before we touch MCP at all. Sanity-check via `sqlite3 data/playground.db "SELECT * FROM species;"` if you have the CLI, or a quick `tsx -e "..."` snippet.

## Step 3 — MCP server skeleton (`src/server.ts`)

Use the SDK's high-level helper:

```ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const server = new McpServer({ name: "playground", version: "0.1.0" });

// (resources + tools registered here in next steps)

await server.connect(new StdioServerTransport());
```

**Critical gotcha:** stdio transport means **stdout is the protocol channel**. Never `console.log` — it corrupts the JSON-RPC stream. Always `console.error` for diagnostics (stderr is fine).

Smoke-test it with the **MCP Inspector** before wiring any client:

```
npx @modelcontextprotocol/inspector npx tsx src/server.ts
```

The Inspector opens a browser UI showing tools, resources, and a live request log. This is your debugger — keep it open during development.

## Step 4 — Resources (`src/resources.ts`)

Register two:

- `species://list` — returns a JSON array of all species.
- `species://{id}` — a templated resource for a single species, including a count of recent sightings.

Resources should be **read-only** and **cheap**. The model treats them as context it can pull, not actions. Pattern:

```ts
server.registerResource(
  "species-list",
  "species://list",
  { title: "Species", description: "All species in the catalog" },
  async (uri) => ({
    contents: [{ uri: uri.href, mimeType: "application/json",
                 text: JSON.stringify(db.prepare("SELECT * FROM species").all()) }]
  })
);
```

## Step 5 — Tools (`src/tools.ts`)

Three tools, each with a `zod` input schema (the SDK auto-derives the JSON Schema the model sees):

1. **`search_sightings`** — args: `{ speciesName?: string; location?: string; since?: string }`. Read-only filtered query. Demonstrates parameterized SQL via prepared statements.
2. **`add_sighting`** — args: `{ speciesId: number; location: string; observedAt: string; observer?: string; notes?: string }`. Write path. Demonstrates a mutation tool and how the model is asked to confirm before invoking.
3. **`get_species_summary`** — args: `{ speciesId: number }`. Composite read: returns the species row plus aggregated stats (sighting count, most recent, distinct locations). Demonstrates returning richer structured content.

Each tool returns `{ content: [{ type: "text", text: "..." }] }`. For structured data, return JSON-stringified text — clients render it cleanly and the model parses it well.

**Security note even in a toy:** every SQL call uses prepared statements with bound parameters. Never string-concatenate input. This habit is what will keep your real SQL Server server safe.

## Step 6 — Wire up to Claude Desktop (Windows)

Config file: `%APPDATA%\Claude\claude_desktop_config.json`. Add:

```json
{
  "mcpServers": {
    "playground": {
      "command": "npx",
      "args": ["tsx", "C:\\Users\\Jacob WPS\\wkspaces\\MCPServerPlayground\\src\\server.ts"]
    }
  }
}
```

Quit Claude Desktop fully (tray icon → Exit) and relaunch. The hammer icon in the message box should show your tools. If it doesn't appear, check `%APPDATA%\Claude\logs\mcp*.log`.

## Step 7 — Wire up to Claude Code

From any project directory: `claude mcp add playground -- npx tsx "C:\Users\Jacob WPS\wkspaces\MCPServerPlayground\src\server.ts"` — this registers the server in user scope. Verify with `claude mcp list`. Tools become available as `mcp__playground__<tool_name>`.

(Equivalent JSON edit, if you prefer: add to `mcpServers` in `~/.claude.json` or the per-project `.mcp.json`.)

## Step 8 — Test scenarios

In either client, try these in order — each exercises a different primitive:

1. *"What species are in the playground database?"* → exercises `species://list` resource.
2. *"Show me sightings of the snow leopard since January 2026."* → `search_sightings`.
3. *"Add a sighting: snow leopard in Ladakh today, observed by me, no notes."* → `add_sighting`. Notice the client prompts for confirmation before invoking a write tool — that's the user-consent layer of MCP.
4. *"Give me a summary of species id 2."* → `get_species_summary`.
5. Re-run #2 to confirm the new sighting appears — proves the write actually persisted.

If something misbehaves, switch to the MCP Inspector to inspect raw request/response.

## Step 9 — Bridging back to ASP.NET + SQL Server

Two real-world deltas to be aware of when you build the production server:

1. **Transport changes.** stdio assumes the client can spawn the server as a subprocess on the same machine. For an MCP server fronting an internal company DB that multiple users / clients hit, you want **Streamable HTTP** transport, hosted alongside (or as) your ASP.NET app. The SDK has an HTTP transport; the C# SDK has the same primitives if you'd rather not reach for Node in production.
2. **Database access changes, philosophy doesn't.** Swap `better-sqlite3` for `mssql` (Node) or `Microsoft.Data.SqlClient` (C#). Keep the prepared-statement habit. The `db.ts` boundary in this toy is exactly the seam that gets replaced.
3. **Auth and authorization** — outside the toy, but the question to start asking is: who is the *user* behind a tool call, and how does the MCP server enforce row-level access on their behalf? For an internal corporate DB this is the most important real-world question that the toy does not answer.

## Verification

- ✅ `npm run seed` exits 0 and `data/playground.db` exists.
- ✅ `npx @modelcontextprotocol/inspector npx tsx src/server.ts` lists 2 resources and 3 tools, and each tool runs successfully from the Inspector UI.
- ✅ Claude Desktop shows the hammer icon and lists the tools after restart.
- ✅ `claude mcp list` shows `playground` as connected.
- ✅ All 5 test prompts in Step 8 produce sensible answers, including the cross-step persistence check.

## Stretch goals (optional, after the core works)

- Add a `prompts/` registration so the user can invoke a saved prompt like "weekly sighting digest."
- Add a resource subscription so the client gets notified when the DB changes.
- Port the server to **Streamable HTTP** transport and host it locally on `http://localhost:3000/mcp` — this rehearses the move you'll make for production.
- Re-implement the same server in C# using the official C# MCP SDK as a side-by-side comparison — directly relevant if your real server will be ASP.NET-hosted.

## Critical files in this plan

- [src/server.ts](src/server.ts) — entrypoint, transport wiring
- [src/db.ts](src/db.ts) — SQLite handle + prepared statements (the seam you'll later swap for `mssql`)
- [src/tools.ts](src/tools.ts) — zod-validated tool handlers
- [src/resources.ts](src/resources.ts) — resource handlers
- [scripts/seed.ts](scripts/seed.ts) — schema + seed data