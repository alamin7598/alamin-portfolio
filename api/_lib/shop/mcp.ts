import type { AgentTool } from '../../../shared/agentTools.js';
import { price } from '../landingPage.js';
import { tx } from '../../../shared/shop.js';
import { shopOn, shopView } from './data.js';

/**
 * Read-only MCP tools for the shop (api/mcp.ts lists them while Store → Orders is on). Only published products and
 * their public facts: never stock numbers beyond "in stock", orders, buyers or private file addresses.
 */
export const SHOP_TOOLS: AgentTool[] = [
  {
    name: 'list_products',
    title: 'Shop products',
    description: 'Products for sale in the online shop (physical items delivered, and digital downloads): name, category, price, whether it is in stock and its page link. Optional search text and category.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Words to look for in the name or details.', maxLength: 60 }, category: { type: 'string', description: 'A category name.', maxLength: 60 } }, additionalProperties: false },
  },
  {
    name: 'get_product',
    title: 'One shop product',
    description: 'Everything public about one product: description, price, availability, delivery type, weight and size. Pass its slug (from list_products).',
    inputSchema: { type: 'object', properties: { slug: { type: 'string', description: 'The product slug, e.g. tajweed-book.', maxLength: 60 } }, required: ['slug'], additionalProperties: false },
  },
];

export class ShopToolError extends Error {}

export const shopToolsOn = (settings: unknown) => shopOn(settings);

export const runShopTool = async (origin: string, name: string, args: Record<string, unknown>, settings: unknown) => {
  const v = await shopView(settings, { cached: true });
  const pub = (i: (typeof v.items)[number]) => ({
    slug: i.slug, name: tx(i.title, 'en'), nameBn: i.title.bn || undefined, category: tx(i.category, 'en'), type: i.kind === 'digital' ? 'digital download' : 'physical, delivered',
    price: price(i.price, i.currency), currency: i.currency, inStock: i.inStock, summary: tx(i.detail, 'en'), url: `${origin}/shop/${i.slug}`,
  });
  if (name === 'list_products') {
    const q = String(args.query || '').toLowerCase().slice(0, 60);
    const c = String(args.category || '').toLowerCase().slice(0, 60);
    return v.items.filter(i => (!q || `${i.title.en} ${i.title.bn} ${i.detail.en}`.toLowerCase().includes(q)) && (!c || tx(i.category, 'en').toLowerCase().includes(c))).slice(0, 50).map(pub);
  }
  if (name === 'get_product') {
    const slug = String(args.slug || '').toLowerCase().slice(0, 60);
    const i = v.items.find(x => x.slug === slug);
    if (!i) throw new ShopToolError(`No published product has the slug "${slug}". Use list_products to see them.`);
    return { ...pub(i), description: tx(i.description, 'en'), unit: i.unit, weightGrams: i.weight, size: i.size, images: i.images.map(x => (/^https?:/i.test(x) ? x : origin + x)), howToBuy: `Add it to the cart on ${origin}/shop/${i.slug} and check out on the website.` };
  }
  throw new ShopToolError(`Unknown tool: ${name}`);
};
