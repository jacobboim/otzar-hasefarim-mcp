# Otzar HaSefarim MCP Server

An MCP (Model Context Protocol) server over Jacob Boim's personal archive of
Hebrew seforim, shiur transcripts, and related Torah material (Rav Itchie
Meir Morgenstern, Rav Kluger, Rav Mottel, Rav Nissan Dovid Kivak, and more).

This is a **self-contained** server: the full-text search index (SQLite FTS5
shards, ~500MB) and manifest are committed directly into this repo under
`data/`, copied from the author's own working data folder. There is no
dependency on any other website at runtime — searches run directly against
the bundled data.

## Tools

- `search_seforim(query, author?, category?, limit?)` — full-text search,
  returns a short snippet per matching page.
- `get_page_text(book_slug, page)` — the complete text of one specific page
  (not just a snippet) — use after `search_seforim` to read a promising hit
  in full.
- `list_authors()` — every author/rebbe in the archive with book counts.
- `list_books(author?, category?, limit?)` — browse books.

## Deploying

1. Push this repo to GitHub.
2. Import it on [vercel.com/new](https://vercel.com/new) — no environment
   variables needed, it's a standard Next.js app.
3. Once deployed, the MCP endpoint is:
   `https://<your-deployment>.vercel.app/api/mcp`

### Updating the data later

To add more seforim: update `data/manifest.json` and `data/search/*.db`
(same format `local_search.py` and the main site use), commit, and push —
Vercel redeploys automatically. No code changes needed for new books.

## Local development

```
npm install
npm run build && npm run start
```

Test with the MCP Inspector:

```
npx @modelcontextprotocol/inspector@latest --cli http://localhost:3000/api/mcp --transport http --method tools/list
npx @modelcontextprotocol/inspector@latest --cli http://localhost:3000/api/mcp --transport http --method tools/call --tool-name search_seforim --tool-arg query=תפילה
```

## Adding this as a connector

See `USAGE.md` for plain-language instructions on connecting this to
Claude, ChatGPT, or Gemini, with example prompts.
