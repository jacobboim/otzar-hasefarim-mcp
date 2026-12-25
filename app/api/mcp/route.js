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

const handler = createMcpHandler((server) => {
  server.registerTool(
    "search_seforim",
    {
      description:
        "Full-text search across Jacob Boim's personal Hebrew seforim archive (Otzar HaSefarim) — " +
        "Rav Itchie Meir Morgenstern, Rav Kluger, Rav Mottel, Rav Nissan Dovid Kivak, and more. " +
        "Returns short snippets per matching page so you can scan many hits quickly; " +
        "call get_page_text on the promising ones to read the full page before answering. " +
        "Nikud and common prefixes (ה/ב/ל/ו/מ/כ/ש) are handled automatically — type the term plainly.",
      inputSchema: {
        query: z.string().describe("Hebrew search term or short phrase"),
        author: z.string().optional().describe("Filter to one author/rebbe's name, exact match"),
        category: z
          .string()
          .optional()
          .describe(
            "Filter to one holiday/occasion category (for talks tagged by occasion), e.g. 'purim', 'chanukah', 'pesach', 'sukkos', 'lag baomer', or the Hebrew tag itself"
          ),
        limit: z.number().int().min(1).max(40).optional().describe("Max results, default 15"),
      },
    },
    async ({ query, author, category, limit }) => {
      try {
        const results = search(query, { author, category, limit: limit || 15 });
        if (results.length === 0) {
          return { content: [{ type: "text", text: `No results for "${query}".` }] };
        }
        const lines = results.map((r, i) => {
          const tag = r.close_match ? " [close match]" : "";
          const catTag = r.category ? ` [${r.category}]` : "";
          let line =
            `${i + 1}. ${r.book_title} — ${r.author}${catTag}, p.${r.page}${tag}\n` +
            `   book_slug: ${r.book_slug}\n` +
            `   snippet: ${r.snippet}`;
          const links = viewerLinks(r.book_slug, r.page, query, { localOnly: r.local_only });
          if (links) {
            if (links.viewer_url) line += `\n   viewer: ${links.viewer_url}`;
            line += `\n   pdf: ${links.pdf_url}`;
          } else {
            line += `\n   (local-only text — no public page image; call get_page_text for the full page)`;
          }
          return line;
        });
        return { content: [{ type: "text", text: lines.join("\n\n") }] };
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
        "intentionally short previews only.",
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
      const manifest = getManifest();
      const meta = manifest.books[book_slug];
      if (meta) {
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
      description: "List books in the archive, optionally filtered by author and/or category.",
      inputSchema: {
        author: z.string().optional().describe("Filter to one author/rebbe's name, exact match"),
        category: z.string().optional().describe("Filter to one holiday/occasion category"),
        limit: z.number().int().min(1).max(300).optional().describe("Max results, default 60"),
      },
    },
    async ({ author, category, limit }) => {
      const manifest = getManifest();
      const max = limit || 60;
      const rows = [];
      for (const slug in manifest.books) {
        const b = manifest.books[slug];
        if (author && b.author !== author) continue;
        if (category && b.category !== category) continue;
        rows.push({ slug, ...b });
        if (rows.length >= max) break;
      }
      if (rows.length === 0) {
        return { content: [{ type: "text", text: "No books matched." }] };
      }
      const lines = rows.map(
        (b) =>
          `${b.title} — ${b.author}${b.category ? ` [${b.category}]` : ""} (${b.page_count} pages) — slug: ${b.slug}`
      );
      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
});

export { handler as GET, handler as POST };
