import { words } from "./curriculum";
import { allExperiencePhrases } from "./content-registry";

/** Stable vocabulary identifiers shared by lessons, discovery and review. */
export const allWords = [...words, ...allExperiencePhrases];
