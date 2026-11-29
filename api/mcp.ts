import { clientIp, handle, HttpError, origin, readBody, type Req, type Res, makeThrottle } from './_lib/http.js';
import { AGENT_TOOLS } from '../shared/agentTools.js';
import { MCP_PROTOCOL_VERSIONS, MCP_SERVER, runTool, serverCard, ToolInputError } from './_lib/agent.js';
import { isConfigured } from './_lib/store.js';
import { loadSiteDoc } from './_lib/booking.js';
import { agentsOf } from '../shared/controls.js';
import { knowledgeTools, runKnowledgeTool } from './_lib/knowledge/mcp.js';
import { SHOP_TOOLS, ShopToolError, runShopTool, shopToolsOn } from './_lib/shop/mcp.js';
import { coursesForAgents } from './_lib/portal/route.js';

/**
 * Read-only MCP server (Streamable HTTP, stateless, JSON responses) at /mcp, and its server card at
 * /.well-known/mcp/server-card.json (both rewritten here by vercel.json). No sign-in and no session:
 * every tool only reads public information (shared/agentTools.ts).
 */
const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, Mcp-Protocol-Version',
  'Access-Control-Max-Age': '86400',
};

// in-memory rate limit per address and overall (see makeThrottle)
const throttle = makeThrottle({ max: 240, windowMs: 10 * 60_000, globalMax: 4000, message: 'Too many requests. Please slow down.' });

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };
const ok = (id: Rpc['id'], result: unknown) => ({ jsonrpc: '2.0', id, result });
const fail = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

const answer = async (site: string, m: Rpc, settings?: unknown) => {
  // Module tools: Knowledge (only while its parts are on) and the store (only while its shop is on, api/_lib/shop/mcp.ts).
  const shop = isConfigured() && shopToolsOn(settings);
  const tools = [...AGENT_TOOLS, ...knowledgeTools(settings), ...(shop ? SHOP_TOOLS : [])];
  if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return fail(m?.id, -32600, 'Invalid request');
  const isNotification = m.id === undefined;
  switch (m.method) {
    case 'initialize': {
      const asked = String(m.params?.protocolVersion || '');
      return ok(m.id, {
        protocolVersion: MCP_PROTOCOL_VERSIONS.includes(asked) ? asked : MCP_PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: MCP_SERVER,
        instructions: 'Read-only information about Al Amin (Dhaka, Bangladesh): profile and contact, services, online Quran courses, FAQs, blog articles and free appointment times. Booking is done by the visitor on the website.',
      });
    }
    case 'ping': return ok(m.id, {});
    case 'tools/list':
      return ok(m.id, { tools: tools.map(t => ({ ...t, annotations: { title: t.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } })) });
    case 'tools/call': {
      const name = String(m.params?.name || '');
      const args = m.params?.arguments && typeof m.params.arguments === 'object' ? m.params.arguments : {};
      try {
        // Module tools: online courses (api/_lib/portal), the store (only while its shop is on), Knowledge; the rest from api/_lib/agent.ts
        const data = name === 'list_online_courses' ? await coursesForAgents(site) : shop && SHOP_TOOLS.some(t => t.name === name) ? await runShopTool(site, name, args, settings) : (await runKnowledgeTool(site, name, args, settings)) ?? await runTool(site, name, args);
        const text = typeof (data as any)?.markdown === 'string' ? (data as any).markdown : JSON.stringify(data, null, 2);
        return ok(m.id, { content: [{ type: 'text', text }], structuredContent: Array.isArray(data) ? { items: data } : data, isError: false });
      } catch (e: any) {
        if (e instanceof ToolInputError || e instanceof ShopToolError) return ok(m.id, { content: [{ type: 'text', text: e.message }], isError: true });
        console.error('mcp tool failed', name, e?.message || e);
        return ok(m.id, { content: [{ type: 'text', text: 'This information is temporarily unavailable. Please try again later or visit the website.' }], isError: true });
      }
    }
    default:
      if (isNotification) return null; // notifications/initialized, notifications/cancelled …
      return fail(m.id, -32601, `Method not found: ${m.method}`);
  }
};

export default handle(async (req: Req, res: Res) => {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  const site = origin(req);

  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  // Settings → Search & languages → AI agents: the MCP server (and its card) can be switched off.
  const settings = isConfigured() ? (await loadSiteDoc().catch(() => null))?.data.settings : undefined;
  if (!agentsOf(settings).mcp) {
    res.status(404);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
    res.send(JSON.stringify(fail(null, -32601, 'The MCP server is switched off on this site.')));
    return;
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && String(req.query.action || '') === 'card') {
    res.status(200);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(JSON.stringify(serverCard(site), null, 2));
    return;
  }

  // No server-sent event stream: this server only answers requests (allowed by the Streamable HTTP transport).
  if (req.method !== 'POST') {
    res.status(405);
    res.setHeader('Allow', 'POST, OPTIONS');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(JSON.stringify(fail(null, -32000, 'Use POST with a JSON-RPC message. Server card: /.well-known/mcp/server-card.json')));
    return;
  }

  throttle(clientIp(req));
  let body: any;
  try { body = await readBody(req, 100_000); } catch { body = undefined; }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (body === undefined || body === null || (typeof body !== 'object')) { res.status(400).send(JSON.stringify(fail(null, -32700, 'Parse error'))); return; }

  const batch = Array.isArray(body);
  const msgs: Rpc[] = batch ? body.slice(0, 20) : [body];
  const out = (await Promise.all(msgs.map(m => answer(site, m, settings)))).filter(Boolean);
  if (!out.length) { res.status(202).send(''); return; } // only notifications
  res.status(200).send(JSON.stringify(batch ? out : out[0]));
});
