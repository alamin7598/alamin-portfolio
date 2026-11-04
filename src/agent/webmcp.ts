/**
 * WebMCP: offers the site's read-only tools (shared/agentTools.ts) to AI agents running in the visitor's
 * browser through navigator.modelContext. Each tool calls the site's own MCP endpoint (/mcp), so the
 * browser tools and the remote MCP server always answer the same way. Does nothing in normal browsers.
 */
import { AGENT_TOOLS } from '../../shared/agentTools';

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

const callTool = async (name: string, input: unknown): Promise<ToolResult> => {
  try {
    const r = await fetch('/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'tools/call', params: { name, arguments: input && typeof input === 'object' ? input : {} } }),
    });
    const j = await r.json();
    if (j.error) return { content: [{ type: 'text', text: String(j.error.message || 'Error') }], isError: true };
    return j.result as ToolResult;
  } catch {
    return { content: [{ type: 'text', text: 'The site could not be reached. Please try again.' }], isError: true };
  }
};

export const registerWebMcp = () => {
  const mc = (navigator as any).modelContext;
  if (!mc) return;
  const tools = AGENT_TOOLS.map(t => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
    annotations: { title: t.title, readOnlyHint: true },
    execute: (input: unknown) => callTool(t.name, input),
  }));
  try {
    if (typeof mc.registerTool === 'function') for (const t of tools) mc.registerTool(t);
    else if (typeof mc.provideContext === 'function') mc.provideContext({ tools });
  } catch (e) {
    console.warn('WebMCP registration failed', e);
  }
};
