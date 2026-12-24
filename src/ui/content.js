import { buildContent } from "../engine/content.js";
import reviews from "../../content/reviews.json";
import sources from "../../content/sources.json";
import terms from "../../content/terms.json";
import tracks from "../../content/tracks.json";
import variants from "../../content/variants.json";

const files = import.meta.glob("../../content/*/*.json", { eager: true, import: "default" });
export const content = buildContent({ tracks, units: Object.values(files), variants, terms, sources, reviews });
