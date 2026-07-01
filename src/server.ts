import express, { Request, Response } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { registerResources } from "./resources.js";
import { registerTools } from "./tools.js";

const PORT = Number(process.env.PORT ?? 3000);

const app = express();
app.use(express.json());

// One MCP endpoint that accepts JSON-RPC messages as POST bodies.
//
// Stateless mode: build a fresh McpServer + transport per request, dispatch,
// and tear down when the response closes. This works because all our domain
// state lives in the SQLite singleton in db.ts — the McpServer instance is
// just a dispatcher with no per-conversation state.
app.post("/mcp", async (req: Request, res: Response) => {
  const server = new McpServer({ name: "playground", version: "0.1.0" });
  registerResources(server);
  registerTools(server);

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // disables session tracking
  });

  res.on("close", () => {
    transport.close();
    server.close();
  });

  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

// Plain HTTP route — useful for `curl http://localhost:3000/health`
// to confirm the server is alive without speaking JSON-RPC.
app.get("/health", (_req: Request, res: Response) => {
  res.json({ ok: true, transport: "streamable-http" });
});

app.listen(PORT, () => {
  // stdout is no longer the protocol channel, so console.log is safe again.
  console.log(`[playground] HTTP MCP server listening on http://localhost:${PORT}/mcp`);
  console.log(`[playground] Health check    http://localhost:${PORT}/health`);
});
