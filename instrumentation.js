// Wires this server's MCP OpenTelemetry spans into Vercel's own MCP
// observability dashboard (Project -> Observability -> MCP, once deployed).
// mcp-handler already emits one span per JSON-RPC message (method called,
// which tool, latency, success/error, protocol version, which MCP client
// connected -- e.g. "claude-ai", "chatgpt", "gemini-cli"); this just
// registers @vercel/otel so Vercel actually collects and shows them. No
// extra accounts, env vars, or storage needed -- this is read-only
// telemetry about calls, not request arguments/content (no search queries
// or book names are captured here; see the custom logging path for that).
//
// Per Next.js's instrumentation convention, `register()` runs once when the
// serverless function cold-starts, before any request is handled.
import { registerMcpOTel } from "mcp-handler/otel";

export function register() {
  registerMcpOTel();
}
