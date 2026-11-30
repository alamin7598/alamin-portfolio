/**
 * Read-only tools offered to AI agents, shared by the MCP server (api/mcp.ts) and the in-browser
 * WebMCP registration (src/agent/webmcp.ts), so both describe exactly the same tools.
 * None of them changes anything or reveals private data (bookings, leads, students stay admin-only).
 */
export type AgentTool = {
  name: string;
  title: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties?: boolean };
};

const noInput = { type: 'object', properties: {}, additionalProperties: false } as const;

export const AGENT_TOOLS: AgentTool[] = [
  {
    name: 'get_profile',
    title: 'Profile and contact details',
    description: 'Who Al Amin is (Hafez, Quran & Tajweed instructor and AI technologist in Dhaka, Bangladesh), the languages he works in, and how to contact him (email, phone, WhatsApp, website, social profiles).',
    inputSchema: noInput,
  },
  {
    name: 'list_services',
    title: 'Services',
    description: 'The services offered (Quran & Tajweed teaching, AI-driven web development, IT & admin operations, AI agents & automation, graphics & social media, institution management) with what each includes and its page link.',
    inputSchema: noInput,
  },
  {
    name: 'list_courses',
    title: 'Online Quran courses and plans',
    description: 'Online Quran & Tajweed courses and monthly plans: level, what each covers, lessons and prices, and whether enrolment is open.',
    inputSchema: noInput,
  },
  {
    name: 'list_online_courses',
    title: 'Self-paced online courses',
    description: 'Published online (self-paced) courses: title, summary, level, language, number of lessons and length, fee or free, and the page link where a visitor can enrol. Lesson content is only for enrolled learners.',
    inputSchema: noInput,
  },
  {
    name: 'get_faqs',
    title: 'Frequently asked questions',
    description: 'Common questions and answers about services, appointments, languages, location and work examples.',
    inputSchema: noInput,
  },
  {
    name: 'search_blog_posts',
    title: 'Search the blog',
    description: 'Search published articles (Quran & Tajweed, Islamic teaching, AI, web development, marketing, office operations) by words in the title, summary or tags. Returns title, summary, date, category and URL.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to look for. Leave empty to list the newest posts.' },
        category: { type: 'string', description: 'Optional exact category name, e.g. "Quran & Tajweed".' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_blog_post',
    title: 'Read a blog post',
    description: 'The full text (Markdown) of one published article, by its slug (the last part of its URL, e.g. "tajweed-for-beginners-where-to-start").',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string', description: 'Article slug from search_blog_posts or the URL /blog/<slug>.' } },
      required: ['slug'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_available_slots',
    title: 'Free appointment times',
    description: 'Appointment types (consultations, trial classes) and their free time slots for a month, in ISO 8601 UTC with the owner\'s timezone. Without type_id it lists the types. This only reads availability; booking is done by the visitor on the website (/#appointment).',
    inputSchema: {
      type: 'object',
      properties: {
        type_id: { type: 'string', description: 'Appointment type id from the list. Omit to get the list of types.' },
        month: { type: 'string', pattern: '^\\d{4}-\\d{2}$', description: 'Month as YYYY-MM. Defaults to the current month.' },
      },
      additionalProperties: false,
    },
  },
];
