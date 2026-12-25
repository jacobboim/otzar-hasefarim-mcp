# Example output

`sample-thematic-report.md` is a real answer produced against this server —
a research pass on "drinking on Purim" across the archive (Rav Kluger, Rav
Itchie Meir Morgenstern, Rav Nissan Dovid Kivak), delivered as a Claude Doc
and exported to PDF.

It's kept here as a concrete target for the depth and shape described in the
server's `instructions` (see `app/api/mcp/route.js`) and in `USAGE.md`:

- multiple search angles, not one query
- full pages read before writing anything, not just snippets
- findings grouped by theme, not by document
- every claim cited to a specific sefer + page, with a working link
- Hebrew terms kept untranslated, pesukim given in Hebrew and English
- a closing sourced table
- delivered as a standalone document (and, where the environment supports
  it, exported as a PDF), not just a block of chat text

No MCP server can force a calling AI to match this — the tools only return
data, they can't make a model read more carefully or make a non-Claude
client generate a file. This file exists so a model that reads the server's
instructions, or a person setting one up, has something concrete to compare
against rather than a one-line description.
