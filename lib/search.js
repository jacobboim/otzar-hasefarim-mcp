// Ported from the main site's pages/api/search.js, with two changes for this
// MCP server's own purposes:
//   1. category filtering (for Jacob's Moadim/holiday-tagged talks), with the
//      same English/transliterated alias map used by his local_search.py tool.
//   2. a separate getFullPageText() for the deep-dive tool — the shard files
//      already store the complete OCR'd/extracted text per page in norm_text;
//      the live website's own API only ever exposes a 12-token snippet of it,
//      but that's a UI choice over there, not a limit of the data itself.
const { getAllShardDbs, getShardDbForBook, getManifest } = require("./db");
const { normalize, prefixVariants } = require("./normalize");

const CATEGORY_ALIASES = {
  purim: "פורים",
  chanukah: 'חנוכה',
  hanukkah: 'חנוכה',
  pesach: "פסח",
  passover: "פסח",
  shavuos: "שבועות",
  shavuot: "שבועות",
  sukkos: "סוכות",
  sukkot: "סוכות",
  "lag baomer": 'ל"ג בעומר',
  lagbaomer: 'ל"ג בעומר',
  "shabbos hagadol": "שבת הגדול",
  "tu bav": "טו באב",
  "hilula mohoranat": 'הילולת מוהרנ"ת',
  "hilula moharanat": 'הילולת מוהרנ"ת',
  mohorant: 'הילולת מוהרנ"ת',
  nosson: 'הילולת מוהרנ"ת',
  "hilula rabbeinu": "הילולת רבינו",
  general: "כללי",
  misc: "כללי",
};

function resolveCategory(value) {
  if (!value) return null;
  const v = value.toString().trim();
  const lower = v.toLowerCase();
  if (CATEGORY_ALIASES[lower]) return CATEGORY_ALIASES[lower];
  return v; // assume it's already the Hebrew tag
}

function ftsQuote(token) {
  return `"${token.replace(/"/g, '""')}"`;
}

function variantGroup(token) {
  const variants = prefixVariants(token);
  if (variants.length === 1) return ftsQuote(variants[0]);
  return `(${variants.map(ftsQuote).join(" OR ")})`;
}

function bookMeta(bookSlug) {
  const manifest = getManifest();
  return manifest.books[bookSlug] || null;
}

function search(query, { author = null, category = null, limit = 15 } = {}) {
  const normQ = normalize(query || "");
  const tokens = normQ.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const matchQuery = tokens.map(variantGroup).join(" ");
  const nearQuery = tokens.length > 1 ? `NEAR(${tokens.map(ftsQuote).join(" ")}, 16)` : null;

  const resolvedCategory = resolveCategory(category);

  function runQuery(db, ftsQueryStr) {
    return db
      .prepare(
        `SELECT f.book_slug, f.page, rank,
                snippet(pages_fts, 0, '\u0001', '\u0002', '…', 20) AS snippet
         FROM pages_fts f
         WHERE pages_fts MATCH ?
         ORDER BY rank
         LIMIT 200`
      )
      .all(ftsQueryStr);
  }

  const nearKeys = new Set();
  let nearRows = [];
  let fallbackRows = [];
  for (const db of getAllShardDbs()) {
    if (nearQuery) {
      try {
        const rs = runQuery(db, nearQuery);
        for (const r of rs) nearKeys.add(`${r.book_slug}#${r.page}`);
        nearRows.push(...rs);
      } catch (e) {
        // malformed NEAR query on this shard - skip proximity tier for it
      }
    }
    try {
      fallbackRows.push(...runQuery(db, matchQuery));
    } catch (e) {
      // skip a shard that errors on the plain match query
    }
  }
  nearRows.sort((a, b) => a.rank - b.rank);
  fallbackRows = fallbackRows.filter((r) => !nearKeys.has(`${r.book_slug}#${r.page}`));
  fallbackRows.sort((a, b) => a.rank - b.rank);

  let rows = [...nearRows, ...fallbackRows];

  // author / category filters applied post-join against the manifest (manifest
  // lookups are cheap/in-memory; avoids needing a books table per shard)
  const results = [];
  for (const r of rows) {
    const meta = bookMeta(r.book_slug);
    if (!meta) continue;
    if (author && meta.author !== author) continue;
    if (resolvedCategory && meta.category !== resolvedCategory) continue;
    results.push({
      book_slug: r.book_slug,
      book_title: meta.title,
      author: meta.author,
      category: meta.category || null,
      page: r.page,
      close_match: nearKeys.has(`${r.book_slug}#${r.page}`),
      local_only: !!meta.local_only,
      source: meta.source || "archive",
      sefaria_url: meta.source === "sefaria" ? meta.sefaria_url : null,
      drive_root_url: meta.source === "drive_ocr" ? meta.drive_root_url : null,
      snippet: r.snippet
        .split("\u0001")
        .map((part, i) => (i === 0 ? part : part.replace("\u0002", "")))
        .join("")
        .replace(/\u0001|\u0002/g, ""),
    });
    if (results.length >= limit) break;
  }
  return results;
}

function getFullPageText(bookSlug, page) {
  const db = getShardDbForBook(bookSlug);
  if (!db) return { error: `Unknown book_slug: ${bookSlug}` };
  const row = db
    .prepare(`SELECT norm_text FROM pages_fts WHERE book_slug = ? AND page = ?`)
    .get(bookSlug, page);
  if (!row) return { error: `No page ${page} found for book_slug ${bookSlug}` };
  const meta = bookMeta(bookSlug);
  return {
    book_slug: bookSlug,
    book_title: meta ? meta.title : null,
    author: meta ? meta.author : null,
    page,
    text: row.norm_text,
  };
}

module.exports = { search, getFullPageText, resolveCategory };
