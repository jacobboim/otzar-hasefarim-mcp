# Using the Otzar HaSefarim MCP Server

This connects an AI assistant (Claude, ChatGPT, Gemini, or any other MCP-aware
tool) directly to a personal archive of Hebrew seforim, shiur transcripts,
and Chassidus material — Rav Itchie Meir Morgenstern, Rav Kluger, Rav Mottel,
Rav Nissan Dovid Kivak, and more — so the AI can search the real text and
answer questions grounded in the actual sources, not its general training
knowledge.

**Server URL:** `https://otzar-hasefarim-mcp.vercel.app/api/mcp`

## What it can do

Once connected, the AI gains four abilities:

- **Search** the full archive for any Hebrew term or phrase.
- **Read a full page** of any sefer it finds, not just a short snippet —
  so it can actually understand and quote the teaching in context.
- **List every author/rebbe** in the archive.
- **Browse books** by author or by holiday/occasion category (for talks
  tagged by Purim, Chanukah, Pesach, etc.).

The AI decides on its own when to use these — you don't need to name the
tool, just ask your question naturally.

## What kind of answer to expect

The server tells every connecting AI (via its MCP `instructions`) to search
from several angles, read full pages rather than short snippets, organize
multi-source findings by theme with sefer+page citations, and — for any
substantive question — deliver the whole answer as a standalone document
(exported as a PDF where the environment supports it), not just a block of
chat text. A plain, short chat reply is meant for when you explicitly ask
for something quick or "plain text."

This is guidance a model can follow, not something the server can force: a
Claude session can actually produce a document and a PDF; ChatGPT or Gemini
have no equivalent built-in capability, so at best they'll give you a
longer, better-organized chat answer rather than a separate file. See
`examples/sample-thematic-report.md` in this repo for what full compliance
looks like in practice.

## Connecting it

### Claude (claude.ai or the Claude app)

1. Go to **Settings → Connectors**.
2. Click **Add custom connector**.
3. Paste in the server URL above.
4. Save. In any new chat, Claude can now use it — no further setup.

### ChatGPT

1. In ChatGPT, go to **Settings → Connectors** (this requires a paid plan;
   availability of custom MCP connectors varies by plan and is still rolling
   out, so look for "Add connector" or "Developer mode" if you don't see it).
2. Add a new connector with the URL above.
3. Enable it for the chat, or ask ChatGPT to use it directly.

### Gemini

1. Gemini's MCP support is newer and mostly available through the **Gemini
   CLI** or **Gemini Enterprise/Workspace** connectors UI, rather than the
   consumer Gemini app.
2. In the Gemini CLI, add it to your `settings.json` under `mcpServers`, or
   use the equivalent connector-setup flow in your Gemini environment,
   pointing at the URL above.
3. If your version of Gemini doesn't yet support custom MCP servers, this
   same URL also works as a plain web API — see "Without MCP support" below.

### Without MCP support (any AI with web access)

If your AI tool can fetch web pages but doesn't support MCP connectors yet,
you can still get it to use this data: tell it to send a request to
`https://otzar-hasefarim-mcp.vercel.app/api/mcp` using the MCP JSON-RPC
protocol, or more simply, point it at the underlying search site directly:
`https://otzar-hasefarim.vercel.app` (works for anything that isn't one of
the newer, not-yet-public additions).

## Example prompts

A good first prompt, to get oriented:

> "What sefarim and authors are available on your otzar hasefarim connector?
> List them out."

This confirms the connection works and shows the AI's own understanding of
what's there before you ask a real question.

Then, straightforward lookups:

> "Search the Otzar HaSefarim archive for מידת הבטחון and summarize what you
> find."

> "What does Rav Kluger say about Torah י in Likutei Moharan?"

> "Look through Rav Nissan Dovid Kivak's talks tagged for Purim and tell me
> the main themes he returns to."

> "Does Rav Itchie Meir Morgenstern discuss שמחה anywhere? Give me a few
> distinct sources, not just one."

Asking for depth (this is where `get_page_text` matters — without it, an
AI would only see a short snippet per hit):

> "Find a few sources on תפילה and actually read the full pages, not just the
> search snippets, before summarizing — I want the real content of the
> teaching, not just that the word appears."

Comparative / thematic questions (the AI should search multiple times and
synthesize):

> "Compare how Rav Kluger and Rav Itchie Meir Morgenstern each talk about
> הכנעה — what's similar, what's distinct to each?"

Edge cases worth trying, to see the archive's actual boundaries:

> "Is there anything here on [an obscure or very specific topic]?" — a good
> way to see how the AI handles few or no results honestly, rather than
> inventing something.

> "Search for a term with nikud (vowel points) in it" — the search ignores
> nikud automatically, so this should still work.

> "Ask it something only Rav Mottel's seven books could answer" — a good
> test of whether the AI notices when a source is thin (7 books) versus deep
> (750+ for Rav Itchie Meir Morgenstern) and says so rather than overstating
> its confidence.

## A note on what's "local-only"

Some newer additions (certain Rav Kivak material) exist only in this
archive's data, not on the public viewer website. For those, search results
won't include a link to a nicely formatted page — the AI will just show you
the full text directly, since there's nowhere else to send you to see it.
Everything else links out to the live page viewer and the underlying PDF.
