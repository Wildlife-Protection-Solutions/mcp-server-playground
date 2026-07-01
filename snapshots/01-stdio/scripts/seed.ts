import Database from "better-sqlite3";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { mkdirSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(__dirname, "..", "data");
mkdirSync(dataDir, { recursive: true });

const dbPath = resolve(dataDir, "playground.db");
const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  DROP TABLE IF EXISTS sightings;
  DROP TABLE IF EXISTS species;

  CREATE TABLE species (
    id INTEGER PRIMARY KEY,
    common_name TEXT NOT NULL,
    scientific_name TEXT NOT NULL UNIQUE,
    conservation_status TEXT NOT NULL CHECK(conservation_status IN
      ('LC','NT','VU','EN','CR','EW','EX'))
  );

  CREATE TABLE sightings (
    id INTEGER PRIMARY KEY,
    species_id INTEGER NOT NULL REFERENCES species(id),
    location TEXT NOT NULL,
    observed_at TEXT NOT NULL,
    observer TEXT,
    notes TEXT
  );

  CREATE INDEX idx_sightings_species     ON sightings(species_id);
  CREATE INDEX idx_sightings_observed_at ON sightings(observed_at);
`);

const speciesRows = [
  { id: 1, common: "Snow Leopard",     sci: "Panthera uncia",            status: "VU" },
  { id: 2, common: "African Elephant", sci: "Loxodonta africana",        status: "EN" },
  { id: 3, common: "Mountain Gorilla", sci: "Gorilla beringei beringei", status: "EN" },
  { id: 4, common: "Bald Eagle",       sci: "Haliaeetus leucocephalus",  status: "LC" },
  { id: 5, common: "Vaquita",          sci: "Phocoena sinus",            status: "CR" },
];

const sightingRows = [
  { sp: 1, loc: "Hemis NP, Ladakh, India",     at: "2026-01-12T07:30:00Z", obs: "A. Sharma",   notes: "Tracks in fresh snow at 4200m" },
  { sp: 1, loc: "Spiti Valley, India",         at: "2026-02-04T16:10:00Z", obs: "K. Dorje",    notes: "Adult female with cub" },
  { sp: 1, loc: "Sagarmatha NP, Nepal",        at: "2025-12-19T09:45:00Z", obs: "M. Tamang",   notes: null },
  { sp: 2, loc: "Tarangire NP, Tanzania",      at: "2026-03-22T06:50:00Z", obs: "J. Kimaro",   notes: "Herd of ~30 near Silale swamp" },
  { sp: 2, loc: "Kruger NP, South Africa",     at: "2026-04-02T17:00:00Z", obs: "L. Botha",    notes: "Two bulls sparring" },
  { sp: 2, loc: "Amboseli NP, Kenya",          at: "2025-11-15T08:20:00Z", obs: "N. Kioko",    notes: null },
  { sp: 3, loc: "Bwindi Impenetrable, Uganda", at: "2026-02-28T11:15:00Z", obs: "R. Tumwine",  notes: "Habituated Mubare group" },
  { sp: 3, loc: "Volcanoes NP, Rwanda",        at: "2026-04-18T10:00:00Z", obs: "C. Uwase",    notes: "Silverback + 4 juveniles" },
  { sp: 4, loc: "Skagit River, WA, USA",       at: "2026-01-30T14:00:00Z", obs: "T. Reyes",    notes: "Pair perched, salmon run" },
  { sp: 4, loc: "Kachemak Bay, AK, USA",       at: "2025-10-08T13:15:00Z", obs: "S. Anchorage", notes: null },
  { sp: 4, loc: "Chesapeake Bay, MD, USA",     at: "2026-03-11T09:00:00Z", obs: "D. Brooks",   notes: "Juvenile, 3rd-year plumage" },
  { sp: 5, loc: "Gulf of California, Mexico",  at: "2025-09-22T11:30:00Z", obs: "E. Ruiz",     notes: "Acoustic detection only" },
  { sp: 5, loc: "Gulf of California, Mexico",  at: "2026-02-15T10:00:00Z", obs: "E. Ruiz",     notes: "Visual confirm — 2 individuals" },
  { sp: 1, loc: "Annapurna Cons. Area, Nepal", at: "2026-04-29T18:30:00Z", obs: "P. Gurung",   notes: "Camera-trap, dusk" },
  { sp: 2, loc: "Chobe NP, Botswana",          at: "2026-04-05T07:00:00Z", obs: "L. Botha",    notes: "Crossing Chobe river" },
];

const insertSpecies  = db.prepare("INSERT INTO species  (id, common_name, scientific_name, conservation_status) VALUES (@id, @common, @sci, @status)");
const insertSighting = db.prepare("INSERT INTO sightings (species_id, location, observed_at, observer, notes) VALUES (@sp, @loc, @at, @obs, @notes)");

const seed = db.transaction(() => {
  for (const r of speciesRows)  insertSpecies.run(r);
  for (const r of sightingRows) insertSighting.run(r);
});
seed();

const speciesCount  = db.prepare("SELECT COUNT(*) AS n FROM species").get()  as { n: number };
const sightingCount = db.prepare("SELECT COUNT(*) AS n FROM sightings").get() as { n: number };
console.log(`Seeded ${speciesCount.n} species, ${sightingCount.n} sightings -> ${dbPath}`);
