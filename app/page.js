export default function Home() {
  return (
    <main style={{ fontFamily: "sans-serif", maxWidth: 640, margin: "60px auto", padding: "0 20px" }}>
      <h1>Otzar HaSefarim MCP Server</h1>
      <p>
        An MCP (Model Context Protocol) server over a personal archive of Hebrew seforim,
        shiur transcripts, and related Torah material — full-text searchable, with four tools:
      </p>
      <ul>
        <li><code>search_seforim</code> — full-text search with snippets</li>
        <li><code>get_page_text</code> — full text of one specific page</li>
        <li><code>list_authors</code> — every author/rebbe in the archive</li>
        <li><code>list_books</code> — browse books, optionally by author/category</li>
      </ul>
      <p>
        MCP endpoint: <code>https://otzar-hasefarim-mcp.vercel.app/api/mcp</code>
      </p>
      <p>Add it in Claude under Settings → Connectors → Add custom connector.</p>
    </main>
  );
}
