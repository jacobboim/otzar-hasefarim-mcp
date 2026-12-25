// Self-contained data bundle: data/search/shard-*.db (FTS5 full-text index,
// including full page text in norm_text, not just a snippet) + data/manifest.json
// (book_slug -> {title, author, page_count, shard, category?, local_only?}).
// These are committed straight into THIS repo (copied from Jacob's own
// otzar-hasefarim-data folder), so this server has zero dependency on the
// otzar-hasefarim.vercel.app website at runtime. Mirrors the db-loading
// approach from the main site's lib/db.js, which already runs this way on
// Vercel successfully.
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const REPO_ROOT = process.cwd();
const SEARCH_DIR = path.join(REPO_ROOT, "data", "search");
const MANIFEST_PATH = path.join(REPO_ROOT, "data", "manifest.json");

let _manifest = null;
function getManifest() {
  if (_manifest) return _manifest;
  if (!fs.existsSync(MANIFEST_PATH)) return { books: {} };
  _manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  return _manifest;
}

let _shardDbsByName = null;
function getShardDbsByName() {
  if (_shardDbsByName) return _shardDbsByName;
  _shardDbsByName = new Map();
  if (!fs.existsSync(SEARCH_DIR)) return _shardDbsByName;
  const files = fs.readdirSync(SEARCH_DIR).filter((f) => f.endsWith(".db"));
  for (const f of files) {
    const name = f.replace(/\.db$/, "");
    _shardDbsByName.set(name, new DatabaseSync(path.join(SEARCH_DIR, f), { readOnly: true }));
  }
  return _shardDbsByName;
}

function getAllShardDbs() {
  return Array.from(getShardDbsByName().values());
}

function getShardDbForBook(bookSlug) {
  const manifest = getManifest();
  const entry = manifest.books[bookSlug];
  if (!entry) return null;
  const byName = getShardDbsByName();
  return byName.get(entry.shard) || null;
}

module.exports = { getManifest, getAllShardDbs, getShardDbForBook };
