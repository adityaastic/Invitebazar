/**
 * Maps every font family found across all 211 templates to a guaranteed-valid
 * Google Fonts family name (fixing casing typos, trailing spaces, and commercial/Canva
 * demo fonts so Google Fonts CSS2 never returns HTTP 400 and kills template typography).
 */

export const SYSTEM_FALLBACK_FONTS = new Set([
  "Georgia",
  "Times New Roman",
  "Trebuchet MS",
  "Palatino Linotype",
  "Verdana",
  "Arial",
  "Helvetica",
  "sans-serif",
  "serif",
]);

const FONT_ALIAS_MAP: Record<string, string> = {
  // Exact casing / whitespace fixes for real Google Fonts
  "cinzel": "Cinzel",
  "cinzel decorative": "Cinzel Decorative",
  "cookie": "Cookie",
  "artifika": "Artifika",
  "ropstone": "Cinzel",

  // Gujarati / Indic Unicode fallback
  "amdavad unicode": "Noto Serif Gujarati",

  // Arabic / Islamic / Nikah calligraphy demo fonts
  "hidayatullah demo": "Amiri",
  "alhabsyi demo version": "Amiri",
  "mutiara ramadhan demo": "Scheherazade New",
  "hikmah ramadhan demo": "Scheherazade New",
  "syamsiah arabic": "Amiri",

  // Script / Signature / Calligraphy commercial & demo fonts
  "brittany signature": "Great Vibes",
  "candlescript demo version": "Alex Brush",
  "back to black demo": "Pacifico",
  "back to black bold demo": "Pacifico",
  "blenda script": "Lobster Two",
  "edwardian script itc": "Great Vibes",
  "magnolia script": "Dancing Script",
  "wedding paradise": "Great Vibes",
  "playlist": "Sacramento",
  "amoresa": "Parisienne",
  "beautifully": "Allura",
  "dandeleon vintage demo": "Alex Brush",
  "grange sofany": "Parisienne",

  // Royal / Classic / Display Serif commercial fonts
  "bagnard": "EB Garamond",
  "bagnard sans": "Cinzel",
  "catchy mager": "Playfair Display",
  "agaramond regularsc": "EB Garamond",
  "agrevuecyr-roman": "Cormorant Garamond",
  "time roman": "Libre Baskerville",
  "romic std": "Cormorant Garamond",
  "ravenscroft": "Cinzel Decorative",
  "grandi ligatura": "Cormorant Garamond",
  "quentincaps": "Cinzel",
  "augillion": "Playfair Display",
  "aurora": "Cormorant Garamond",
  "odessa let": "Playfair Display",

  // Clean Sans / Display / Fun commercial fonts
  "canva sans": "Plus Jakarta Sans",
  "lemon milk": "Montserrat",
  "junction": "Plus Jakarta Sans",
  "budmo": "Fredoka",
  "hobo": "Fredoka",
  "comic mono": "Space Mono",
  "bonthing": "Montserrat",
  "kylets": "Cinzel",
  "thei personal use": "Playfair Display",
};

/**
 * Verified Google Fonts axis specs for major multi-weight & italic families.
 * Prevents fuzzy browser faux-bold / faux-italic so invitation typography renders
 * in razor-sharp editorial weights. Single-weight display/script fonts omit axis specs
 * so Google Fonts never returns HTTP 400.
 */
const VERIFIED_FONT_AXES: Record<string, string> = {
  "Cinzel": "wght@400;500;600;700",
  "Cinzel Decorative": "wght@400;700",
  "Playfair Display": "ital,wght@0,400;0,500;0,600;0,700;1,400;1,600",
  "Cormorant Garamond": "ital,wght@0,400;0,500;0,600;0,700;1,400;1,600",
  "Cormorant": "ital,wght@0,400;0,500;0,600;0,700;1,400;1,600",
  "EB Garamond": "ital,wght@0,400;0,500;0,600;0,700;1,400;1,600",
  "Lora": "ital,wght@0,400;0,500;0,600;0,700;1,400;1,600",
  "Libre Baskerville": "ital,wght@0,400;0,700;1,400",
  "Montserrat": "ital,wght@0,400;0,500;0,600;0,700;1,400;1,600",
  "Plus Jakarta Sans": "wght@400;500;600;700",
  "Poppins": "ital,wght@0,400;0,500;0,600;0,700;1,400",
  "Outfit": "wght@400;500;600;700",
  "Quicksand": "wght@400;500;600;700",
  "Noto Serif": "ital,wght@0,400;0,600;0,700;1,400",
  "Noto Sans": "wght@400;500;600;700",
  "Noto Serif Devanagari": "wght@400;500;600;700",
  "Noto Serif Gujarati": "wght@400;500;600;700",
  "Laila": "wght@400;500;600;700",
  "Amiri": "ital,wght@0,400;0,700;1,400",
  "Scheherazade New": "wght@400;600;700",
  "El Messiri": "wght@400;500;600;700",
  "Asul": "wght@400;700",
  "Charm": "wght@400;700",
  "Dancing Script": "wght@400;500;600;700",
  "Philosopher": "ital,wght@0,400;0,700;1,400",
  "Crimson Text": "ital,wght@0,400;0,600;0,700;1,400",
  "Bodoni Moda": "ital,wght@0,400;0,600;0,700;1,400",
  "Newsreader": "ital,wght@0,400;0,600;1,400",
  "Fredoka": "wght@400;500;600;700",
  "DM Serif Display": "ital@0;1",
  "Fanwood Text": "ital@0;1",
  "Lobster Two": "ital,wght@0,400;0,700;1,400",
};

/**
 * Resolves any template `font_family` string into a clean, loadable Google Font
 * (or system font) family name.
 */
export function resolveFontFamily(rawFamily?: string): string {
  const trimmed = (rawFamily || "").trim();
  if (!trimmed) return "Cinzel";
  const lower = trimmed.toLowerCase();
  if (FONT_ALIAS_MAP[lower]) {
    return FONT_ALIAS_MAP[lower];
  }
  return trimmed;
}

/**
 * Returns true if the resolved font family should be requested from Google Fonts.
 */
export function isLoadableGoogleFont(resolvedFamily: string): boolean {
  const trimmed = resolvedFamily.trim();
  if (!trimmed) return false;
  return !SYSTEM_FALLBACK_FONTS.has(trimmed);
}

/**
 * Builds a safe, high-precision Google Fonts CSS2 URL for a single family.
 * Uses verified real weights/italics for editorial multi-weight fonts and clean
 * weight-free queries for single-weight display/script fonts.
 */
export function buildGoogleFontCssUrl(family: string): string {
  const trimmed = family.trim();
  const encoded = encodeURIComponent(trimmed).replace(/%20/g, "+");
  const axis = VERIFIED_FONT_AXES[trimmed];
  return axis
    ? `https://fonts.googleapis.com/css2?family=${encoded}:${axis}&display=swap`
    : `https://fonts.googleapis.com/css2?family=${encoded}&display=swap`;
}
