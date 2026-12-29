import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { search, getFullPageText } from "../../../lib/search";
import { getManifest } from "../../../lib/db";
import driveLinks from "../../../data/drive_links.json";

// Books that are ALSO hosted on the live site get a viewer/PDF link there;
// local_only books (added to Jacob's own data folder but never pushed to the
// website) have no public page image, so normally the full text IS the
// answer, not a link to go read more.
//
// data/drive_links.json maps a book_slug straight to its source PDF on
// Jacob's own Google Drive (the actual file the sefer was OCR'd from), when
// one has been found and confirmed. When a slug has an entry there, the PDF
// link always points at that real Drive file instead of the site's own
// generated /api/pdf endpoint -- and, importantly, this also gives a
// working PDF link to local_only books (most of Rav Nissan Dovid Kivak's
// material) that otherwise have no link at all. Not every book has a Drive
// entry yet; this is filled in incrementally as sources get confirmed.
const SITE = "https://otzar-hasefarim.vercel.app";

function viewerLinks(bookSlug, page, query, { localOnly = false } = {}) {
  const drive = driveLinks[bookSlug];
  if (drive) {
    // Drive's viewer honors a #page=N anchor the same way the site's own
    // PDF viewer does.
    const pdf_url = `${drive}#page=${page}`;
    if (localOnly) return { pdf_url }; // no site-hosted page images to view
    const q = encodeURIComponent(query || "");
    return { viewer_url: `${SITE}/v/${bookSlug}/${page}?q=${q}`, pdf_url };
  }
  if (localOnly) return null; // nothing to link to
  const q = encodeURIComponent(query || "");
  return {
    viewer_url: `${SITE}/v/${bookSlug}/${page}?q=${q}`,
    pdf_url: `${SITE}/api/pdf?book=${bookSlug}#page=${page}`,
  };
}

// Server-level `instructions` (part of the MCP spec's initialize response).
// Not every client surfaces this to the model, and none of it can force a
// non-Claude client to generate an actual document/PDF — that capability
// doesn't exist outside Claude's own platform. This is the strongest lever
// an MCP server has: a standing instruction the calling AI sees before any
// tool call, same as a system prompt addendum. See examples/README.md for
// what compliant, thorough use of this server actually looks like.
const SERVER_INSTRUCTIONS = `
This server gives you full-text search over two combined sources: (1) a
personal Hebrew seforim archive (Rav Itchie Meir Morgenstern, Rav Kluger,
Rav Mottel, Rav Nissan Dovid Kivak, and more — OCR'd from scans, with a
viewer/PDF link per page), and (2) the Chasidut library from Sefaria's own
text database (Me'or Einayim, Tanya, Likutei Moharan, Noam Elimelech, Sefat
Emet, Pri Tzadik, Degel Machaneh Ephraim, and dozens more — born-digital
text, tagged [Sefaria] in results, linking to the book's main Sefaria page
rather than an exact-page PDF since Sefaria's own ref syntax varies by text;
the precise section/segment citation is embedded as a "§ ..." line at the
start of each page's own text instead), plus (3) Mittler Rebbe (Maamarei
Admur HaEmtzaei) and Tzemach Tzedek (Ohr HaTorah) discourses OCR'd from
Jacob's own Google Drive, tagged [Drive OCR] in results, one maamar per
page, with that exact file's own Drive link embedded in the "§ ..." citation
line at the top of each page's text (more precise than the book-root Drive
folder link also shown). All sources are searched together by default. To
use it well:

RESEARCH

- Search from several angles (synonyms, related phrases), not one query.
  A single search under-covers a theme; several catch what one misses.
- Read the full page (get_page_text) on every promising hit before writing
  anything. search_seforim's snippets are short previews only — summarizing
  from the snippet alone produces thin, sometimes wrong answers.
- A single page is often mid-thought, not a self-contained unit: if the
  matched page opens or closes mid-sentence, continues a numbered list
  (א. ב. ג...), references "הנ"ל" (the aforementioned), or the teaching
  clearly started earlier or keeps going, call get_page_text again for
  page-1 and/or page+1 (and keep walking outward) until you can state where
  the idea actually begins and ends. Don't summarize a teaching from one
  page alone when its surrounding pages are one click away.

WRITING THE ANSWER — do this whenever findings touch TWO OR MORE sefarim
or rebbes, even for a short one-word search term. A short query is not a
reason to shorten the answer; it's the user leaving the scope to you.

- Organize by theme/topic, not by document or by rebbe. If several rebbes
  converge on the same point, say so explicitly in prose rather than just
  repeating it under each name; if one source adds something the others
  don't have, call that out too.
- Give each distinct point its own sentence, not a blended paraphrase —
  don't smooth two rebbes' own formulations into one voice.
- Bold the sefer name on its first mention in a section, e.g.
  "**Me'chon Shivtach** lays out the technical source...".
- Keep key Hebrew/Kabbalistic/Chassidic terms untranslated after first use.
- EVERY quoted Hebrew line — not just key terms, the full quoted sentence
  or passage — gets an English translation right alongside it, not left
  to stand alone in Hebrew. A reader who doesn't read Hebrew fluently
  should be able to follow the whole argument from the English alone.
- Cite every claim to its specific sefer + page, and include the link
  search_seforim/get_page_text gave you for that page (viewer, pdf, or
  Drive) — inline, not collected at the bottom.
- Close with a summary table, one row per source, columns: Source | Rebbe |
  Core Teaching | Key Terms | PDF (a link using that row's own page link).
  This table is not optional when more than one sefer is involved.

DELIVERY

- Default to delivering this as a standalone document — a Claude Doc,
  artifact, canvas, or whatever your environment's own equivalent is —
  and export it as a PDF if your environment can do that, rather than
  answering inline in chat. This applies by default, not only for
  obviously "big" questions: a short query like a single term or phrase
  that turns up multiple sefarim/rebbes still gets this treatment. Only
  skip the document and answer directly in chat when the user explicitly
  asked for something quick, short, plain-text, or "just tell me."
- When you do produce a standalone document, your chat reply itself should
  be brief — a sentence or two of orientation and the document/link —
  not a second copy of the full answer pasted into chat as well.
- If your environment genuinely has no way to produce a standalone
  document, answer as thoroughly as the above still allows, in chat.

See examples/sample-thematic-report.md in this project's repository
(jacobboim/otzar-hasefarim-mcp) for a worked example of this depth and
format. This is guidance, not something this server can enforce — follow
it to the extent your own environment is able to.
`.trim();

const handler = createMcpHandler(
  (server) => {
  server.registerTool(
    "search_seforim",
    {
      description:
        "Full-text search across Jacob Boim's personal Hebrew seforim archive (Otzar HaSefarim) — " +
        "Rav Itchie Meir Morgenstern, Rav Kluger, Rav Mottel, Rav Nissan Dovid Kivak, and more — " +
        "PLUS the Chasidut library from Sefaria's own text database (Me'or Einayim, Tanya, Likutei " +
        "Moharan, Noam Elimelech, Sefat Emet, Pri Tzadik, and dozens more), PLUS Mittler Rebbe " +
        "(Maamarei Admur HaEmtzaei) and Tzemach Tzedek (Ohr HaTorah) discourses OCR'd from Jacob's " +
        "Google Drive, searched together. " +
        "Sefaria-sourced results are tagged [Sefaria] and link to that book's main Sefaria page " +
        "(not an exact-page PDF) — the exact section/segment citation is embedded as a \"§ ...\" " +
        "line at the top of get_page_text's own output for those. Drive-OCR results are tagged " +
        "[Drive OCR] and link to that exact file on Drive (one maamar per page) via the same " +
        "\"§ ...\" citation line, plus a link to the sefer's root Drive folder. " +
        "Returns short snippets per matching page so you can scan many hits quickly; " +
        "call get_page_text on the promising ones to read the full page before answering. " +
        "Search from several angles before concluding a topic isn't covered, and read full pages " +
        "(not just snippets) before writing a substantive answer. Whenever results touch 2+ sefarim " +
        "or rebbes — even from a short one-term search — organize the answer by theme with a closing " +
        "Source/Rebbe/Teaching/Key Terms/PDF summary table, translate every quoted Hebrew line into " +
        "English alongside it, and deliver it as a standalone document (exported as a PDF where your " +
        "environment supports it) with only a brief pointer in chat — unless the user explicitly " +
        "asked for a quick or plain-text answer. " +
        "Nikud and common prefixes (ה/ב/ל/ו/מ/כ/ש) are handled automatically — type the term plainly. " +
        "Capped at 150 results per call; when a query has more hits than that, the response reports " +
        "a total and you can page through the rest with `offset` (e.g. offset: 150 for the next page).",
      inputSchema: {
        query: z.string().describe("Hebrew search term or short phrase"),
        author: z.string().optional().describe("Filter to one author/rebbe's name, exact match"),
        category: z
          .string()
          .optional()
          .describe(
            "Filter to one holiday/occasion category (for talks tagged by occasion), e.g. 'purim', 'chanukah', 'pesach', 'sukkos', 'lag baomer', or the Hebrew tag itself"
          ),
        limit: z.number().int().min(1).max(150).optional().describe("Max results per call, default 25"),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Skip this many matches before returning results, for paging past `limit` (default 0)"),
      },
    },
    async ({ query, author, category, limit, offset }) => {
      try {
        const { results, total } = search(query, {
          author,
          category,
          limit: limit || 25,
          offset: offset || 0,
        });
        if (results.length === 0) {
          const text =
            total === 0
              ? `No results for "${query}".`
              : `No results for "${query}" at offset ${offset || 0} (${total} total match(es) — try a lower offset).`;
          return { content: [{ type: "text", text }] };
        }
        const startIndex = offset || 0;
        const lines = results.map((r, i) => {
          const tag = r.close_match ? " [close match]" : "";
          const catTag = r.category ? ` [${r.category}]` : "";
          const srcTag = r.source === "sefaria" ? " [Sefaria]" : r.source === "drive_ocr" ? " [Drive OCR]" : "";
          let line =
            `${startIndex + i + 1}. ${r.book_title} — ${r.author}${catTag}${srcTag}, p.${r.page}${tag}\n` +
            `   book_slug: ${r.book_slug}\n` +
            `   snippet: ${r.snippet}`;
          if (r.sefaria_url) {
            line +=
              `\n   sefaria: ${r.sefaria_url} (links to the book's main page on Sefaria, not this ` +
              `exact segment — Sefaria's own ref syntax varies by text, so call get_page_text for the ` +
              `precise section/segment citation embedded at the top of the page text)`;
          } else if (r.drive_root_url) {
            line +=
              `\n   drive (sefer root): ${r.drive_root_url} (the exact file for this page — a more ` +
              `precise Drive link — is embedded in the "§ ..." citation line at the top of the page ` +
              `text; call get_page_text for it)`;
          } else {
            const links = viewerLinks(r.book_slug, r.page, query, { localOnly: r.local_only });
            if (links) {
              if (links.viewer_url) line += `\n   viewer: ${links.viewer_url}`;
              line += `\n   pdf: ${links.pdf_url}`;
            } else {
              line += `\n   (local-only text — no public page image; call get_page_text for the full page)`;
            }
          }
          return line;
        });
        const shownThrough = startIndex + results.length;
        const footer =
          shownThrough < total
            ? `\n\n— showing ${startIndex + 1}-${shownThrough} of ${total} matches. Call again with ` +
              `offset: ${shownThrough} to see the rest. —`
            : `\n\n— showing ${startIndex + 1}-${shownThrough} of ${total} matches (all of them). —`;
        return { content: [{ type: "text", text: lines.join("\n\n") + footer }] };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Search failed: ${err.message || err}` }],
          isError: true,
        };
      }
    }
  );

  server.registerTool(
    "get_page_text",
    {
      description:
        "Fetch the complete extracted/OCR'd text of one specific page of one specific sefer, " +
        "by book_slug and page number (both returned from search_seforim). Use this to read a " +
        "promising hit in full before writing a detailed answer — search_seforim's snippets are " +
        "intentionally short previews only. A page is often mid-thought: if it opens or closes " +
        "mid-sentence, continues a numbered list, or says 'as above/aforementioned', call this " +
        "again with page-1 or page+1 (same book_slug) and keep walking outward until the idea's " +
        "start and end are both in view — don't settle for one isolated page.",
      inputSchema: {
        book_slug: z.string().describe("The book_slug from a search_seforim result"),
        page: z.number().int().describe("The page number from a search_seforim result"),
      },
    },
    async ({ book_slug, page }) => {
      const result = getFullPageText(book_slug, page);
      if (result.error) {
        return { content: [{ type: "text", text: result.error }], isError: true };
      }
      let text = `${result.book_title} — ${result.author}, p.${result.page}\n\n${result.text}`;
      const neighbors = [page > 1 ? page - 1 : null, page + 1].filter((p) => p !== null).join(" or ");
      text +=
        `\n\n(If this page opens or closes mid-sentence, continues a numbered list, or refers back ` +
        `to something not shown here, call get_page_text again with page ${neighbors} before writing ` +
        `your answer.)`;
      const manifest = getManifest();
      const meta = manifest.books[book_slug];
      if (meta && meta.source === "sefaria") {
        text +=
          `\n\nsefaria: ${meta.sefaria_url} (the book's main page — the precise section/segment ` +
          `is the "§ ..." citation line at the top of this page's text above, not reflected in this link)`;
      } else if (meta && meta.source === "drive_ocr") {
        text +=
          `\n\ndrive (sefer root): ${meta.drive_root_url} (the exact Drive file this page was OCR'd ` +
          `from is already linked in the "§ ..." citation line at the top of this page's text above)`;
      } else if (meta) {
        const links = viewerLinks(book_slug, page, "", { localOnly: meta.local_only });
        if (links) {
          text += "\n\n" + (links.viewer_url ? `viewer: ${links.viewer_url}\n` : "") + `pdf: ${links.pdf_url}`;
        }
      }
      return { content: [{ type: "text", text }] };
    }
  );

  server.registerTool(
    "list_authors",
    {
      description: "List every author/rebbe in the archive with their book count.",
      inputSchema: {},
    },
    async () => {
      const manifest = getManifest();
      const counts = {};
      for (const slug in manifest.books) {
        const a = manifest.books[slug].author || "Unknown";
        counts[a] = (counts[a] || 0) + 1;
      }
      const lines = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .map(([author, count]) => `${author}: ${count} book(s)`);
      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );

  server.registerTool(
    "list_books",
    {
      description:
        "List books in the archive, optionally filtered by author and/or category. Sorted by " +
        "title so pages are stable across calls. Capped at 300 per call; when a filter matches " +
        "more than that, the response reports a total and you can page through the rest with " +
        "`offset` (e.g. offset: 300 for the next page).",
      inputSchema: {
        author: z.string().optional().describe("Filter to one author/rebbe's name, exact match"),
        category: z.string().optional().describe("Filter to one holiday/occasion category"),
        limit: z.number().int().min(1).max(300).optional().describe("Max results per call, default 60"),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Skip this many matches before returning results, for paging past `limit` (default 0)"),
      },
    },
    async ({ author, category, limit, offset }) => {
      const manifest = getManifest();
      const max = limit || 60;
      const start = offset || 0;
      const matched = [];
      for (const slug in manifest.books) {
        const b = manifest.books[slug];
        if (author && b.author !== author) continue;
        if (category && b.category !== category) continue;
        matched.push({ slug, ...b });
      }
      // Stable sort so offset/limit paging is consistent call to call,
      // regardless of manifest.books' own (insertion) key order.
      matched.sort((a, b) => (a.title || "").localeCompare(b.title || "", "he"));
      const total = matched.length;
      const rows = matched.slice(start, start + max);
      if (rows.length === 0) {
        const text =
          total === 0
            ? "No books matched."
            : `No books at offset ${start} (${total} total match(es) — try a lower offset).`;
        return { content: [{ type: "text", text }] };
      }
      const lines = rows.map(
        (b) =>
          `${b.title} — ${b.author}${b.category ? ` [${b.category}]` : ""} (${b.page_count} pages) — slug: ${b.slug}`
      );
      const shownThrough = start + rows.length;
      const footer =
        shownThrough < total
          ? `\n\n— showing ${start + 1}-${shownThrough} of ${total} books. Call again with ` +
            `offset: ${shownThrough} to see the rest. —`
          : `\n\n— showing ${start + 1}-${shownThrough} of ${total} books (all of them). —`;
      return { content: [{ type: "text", text: lines.join("\n") + footer }] };
    }
  );
  },
  {
    instructions: SERVER_INSTRUCTIONS,
    serverInfo: { name: "otzar-hasefarim-mcp", version: "1.2.0" },
  }
);

export { handler as GET, handler as POST };
