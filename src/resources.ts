import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { stmts } from "./db.js";

export function registerResources(server: McpServer): void {
  // ---- species://list -----------------------------------------------------
  // A static resource: a single fixed URI returning the full species catalog.
  server.registerResource(
    "species-list",
    "species://list",
    {
      title: "Species catalog",
      description: "All species in the playground database, as a JSON array.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(stmts.listSpecies.all(), null, 2),
        },
      ],
    }),
  );

  // ---- species://{id} -----------------------------------------------------
  // A templated resource: the {id} segment is parsed out and passed in.
  // The `list` callback enumerates concrete URIs so each species appears
  // individually in the client's resource picker (resources/list response).
  // Without it, the template only shows up under resources/templates/list.
  server.registerResource(
    "species-detail",
    new ResourceTemplate("species://{id}", {
      list: async () => ({
        resources: stmts.listSpecies.all().map((s) => ({
          uri: `species://${s.id}`,
          name: s.common_name,
          description: s.scientific_name,
          mimeType: "application/json",
        })),
      }),
    }),
    {
      title: "Species detail",
      description: "Single species by id (e.g. species://1).",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const idStr = Array.isArray(variables.id) ? variables.id[0] : variables.id;
      const id = Number(idStr);
      const species = Number.isFinite(id) ? stmts.findSpeciesById.get(id) : undefined;

      if (!species) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "text/plain",
              text: `No species with id ${idStr}`,
            },
          ],
        };
      }

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(species, null, 2),
          },
        ],
      };
    },
  );
}
