import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../content/", import.meta.url));
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));

export function loadRaw() {
  const tracks = json("tracks.json");
  const units = readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(ROOT, d.name)).filter((f) => f.endsWith(".json")).sort()
      .map((f) => json(`${d.name}/${f}`)));
  const optional = (p) => (existsSync(join(ROOT, p)) ? json(p) : []);
  return { tracks, units, templates: optional("templates.json"), variants: optional("variants.json"), cases: optional("cases.json"), terms: json("terms.json"), sources: json("sources.json"),
    reviews: existsSync(join(ROOT, "reviews.json")) ? json("reviews.json") : {} };
}

// A review only counts for the exact text that was reviewed.
export const hashOf = (rawQuestion) =>
  createHash("sha256").update(JSON.stringify(rawQuestion)).digest("hex").slice(0, 12);
