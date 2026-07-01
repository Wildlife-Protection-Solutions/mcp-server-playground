import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { stmts } from "./db.js";

export function registerTools(server: McpServer): void {
  // ---- search_sightings ---------------------------------------------------
  server.registerTool(
    "search_sightings",
    {
      title: "Search sightings",
      description:
        "Search wildlife sightings. All filters are optional; returns up to 100 most recent matches.",
      inputSchema: {
        speciesName: z
          .string()
          .optional()
          .describe("Substring of species common name, e.g. 'leopard'"),
        location: z
          .string()
          .optional()
          .describe("Substring of location, e.g. 'Nepal'"),
        since: z
          .string()
          .optional()
          .describe("ISO 8601 timestamp; only sightings on/after this are returned"),
      },
    },
    async ({ speciesName, location, since }) => {
      const rows = stmts.searchSightings.all({
        speciesName: speciesName ?? null,
        location: location ?? null,
        since: since ?? null,
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ count: rows.length, results: rows }, null, 2),
          },
        ],
      };
    },
  );

  // ---- add_sighting -------------------------------------------------------
  // Mutating tool — well-behaved clients prompt the user for consent before invoking.
  server.registerTool(
    "add_sighting",
    {
      title: "Add a sighting",
      description:
        "Record a new wildlife sighting. The client will ask the user to confirm before invoking.",
      inputSchema: {
        speciesId: z
          .number()
          .int()
          .positive()
          .describe("Existing species id — see species://list for valid ids"),
        location: z.string().min(1),
        observedAt: z.string().describe("ISO 8601 timestamp, e.g. 2026-05-08T14:30:00Z"),
        observer: z.string().optional(),
        notes: z.string().optional(),
      },
    },
    async ({ speciesId, location, observedAt, observer, notes }) => {
      const species = stmts.findSpeciesById.get(speciesId);
      if (!species) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `No species with id ${speciesId}. Use species://list to find valid ids.`,
            },
          ],
        };
      }

      const result = stmts.insertSighting.run({
        speciesId,
        location,
        observedAt,
        observer: observer ?? null,
        notes: notes ?? null,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                ok: true,
                sighting_id: Number(result.lastInsertRowid),
                species: species.common_name,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  // ---- get_species_summary ------------------------------------------------
  server.registerTool(
    "get_species_summary",
    {
      title: "Get species summary",
      description:
        "Return a species record plus aggregated sighting stats (count, last seen, distinct locations).",
      inputSchema: {
        speciesId: z.number().int().positive(),
      },
    },
    async ({ speciesId }) => {
      const summary = stmts.speciesSummary.get(speciesId);
      if (!summary || summary.id == null) {
        return {
          isError: true,
          content: [
            { type: "text", text: `No species with id ${speciesId}.` },
          ],
        };
      }
      return {
        content: [
          { type: "text", text: JSON.stringify(summary, null, 2) },
        ],
      };
    },
  );
}
