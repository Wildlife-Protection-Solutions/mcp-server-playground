import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerResources } from "./resources.js";
import { registerTools } from "./tools.js";

const server = new McpServer({ name: "playground", version: "0.1.0" });

registerResources(server);
registerTools(server);

// stdout is reserved for the JSON-RPC protocol stream — never console.log here.
// Diagnostics go to stderr, which the client surfaces in its logs.
console.error("[playground] starting MCP server on stdio");

await server.connect(new StdioServerTransport());
