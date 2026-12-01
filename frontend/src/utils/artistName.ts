// Map this alternate spelling to its catalogue sort name.
const ARTIST_SORT_ALIASES: Record<string, string> = {
  "夢遊病者": "Sleepwalker"
};

// Normalize common ligatures and accents before artist names are compared alphabetically.
const stripAccentsAndLigatures = (input: string): string =>
  input
    .replace(/Æ/g, "Ae")
    .replace(/æ/g, "ae")
    .replace(/Œ/g, "Oe")
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const getSortBaseName = (name?: string | null): string => {
  const raw = (name || "").trim();
  const aliased = ARTIST_SORT_ALIASES[raw] ?? raw;
  return stripAccentsAndLigatures(aliased);
};

// Ignore leading articles so "The ..." sorts under the following word.
export const normalizeArtistName = (name?: string | null): string =>
  getSortBaseName(name)
    .trim()
    .replace(/^(the|a|an)\s+/i, "")
    .toLowerCase();

export const getNormalizedLetter = (name?: string | null): string => {
  const norm = normalizeArtistName(name);
  // Group empty and numeric names under the shared non-letter bucket.
  if (!norm) return "#";
  if (/^[0-9]/.test(norm)) return "#";
  return norm[0].toUpperCase();
};
