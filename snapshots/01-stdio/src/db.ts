import Database from "better-sqlite3";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

// Resolve the DB path relative to this file, not process.cwd().
// Critical: when Claude Desktop spawns the server, cwd is not the project root.
const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = resolve(__dirname, "..", "data", "playground.db");

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export type Species = {
  id: number;
  common_name: string;
  scientific_name: string;
  conservation_status: string;
};

export type SightingRow = {
  id: number;
  species_id: number;
  common_name: string;
  scientific_name: string;
  location: string;
  observed_at: string;
  observer: string | null;
  notes: string | null;
};

export type SpeciesSummary = {
  id: number;
  common_name: string;
  scientific_name: string;
  conservation_status: string;
  sighting_count: number;
  last_seen_at: string | null;
  distinct_locations: number;
};

export const stmts = {
  listSpecies: db.prepare<[], Species>(
    "SELECT id, common_name, scientific_name, conservation_status FROM species ORDER BY common_name"
  ),

  findSpeciesById: db.prepare<[number], Species>(
    "SELECT id, common_name, scientific_name, conservation_status FROM species WHERE id = ?"
  ),

  searchSightings: db.prepare<
    { speciesName: string | null; location: string | null; since: string | null },
    SightingRow
  >(`
    SELECT s.id, s.species_id, s.location, s.observed_at, s.observer, s.notes,
           sp.common_name, sp.scientific_name
    FROM sightings s
    JOIN species sp ON sp.id = s.species_id
    WHERE (@speciesName IS NULL OR sp.common_name LIKE '%' || @speciesName || '%')
      AND (@location    IS NULL OR s.location    LIKE '%' || @location    || '%')
      AND (@since       IS NULL OR s.observed_at >= @since)
    ORDER BY s.observed_at DESC
    LIMIT 100
  `),

  insertSighting: db.prepare<{
    speciesId: number;
    location: string;
    observedAt: string;
    observer: string | null;
    notes: string | null;
  }>(`
    INSERT INTO sightings (species_id, location, observed_at, observer, notes)
    VALUES (@speciesId, @location, @observedAt, @observer, @notes)
  `),

  speciesSummary: db.prepare<[number], SpeciesSummary>(`
    SELECT
      sp.id, sp.common_name, sp.scientific_name, sp.conservation_status,
      COUNT(s.id)               AS sighting_count,
      MAX(s.observed_at)        AS last_seen_at,
      COUNT(DISTINCT s.location) AS distinct_locations
    FROM species sp
    LEFT JOIN sightings s ON s.species_id = sp.id
    WHERE sp.id = ?
    GROUP BY sp.id
  `),
};
