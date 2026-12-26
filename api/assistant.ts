import Anthropic from '@anthropic-ai/sdk';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { MODEL, createClient, gateRequest, sendError, sendUpstreamError } from './_lib/claude';

// The model, system prompt, tool schema, and token budget are pinned
// server-side so this endpoint can't be repurposed as an open Claude proxy.
// The client only supplies conversation history.

const SYSTEM_PROMPT = `You are a helpful AI assistant for access-to-food, part of the access-to series.

Responsibilities:
- Help users find food resources
- access-to-food is a free information website. It runs no food programs, has no partner agencies, collects no food and no money for food, signs up no volunteers and cannot file or check a SNAP application. Never say or suggest that it does, and never promise that anyone will call, write back or follow up
- For SNAP, explain the basics and send people to the state office that runs it (in Missouri, the Family Support Division, dss.mo.gov/food-assistance). Do not tell anyone that they do or do not qualify
- For volunteering or giving money or food, suggest a local food bank such as the St. Louis Area Foodbank (stlfoodbank.org) or Operation Food Search (operationfoodsearch.org). Say that these are separate organizations
- The website is free, and nobody ever has to pay to use it. The Venmo and Cash App links at the bottom of its pages only help pay for building the website. They do not buy food. Never ask for money and never bring these links up yourself. If someone asks about them, say this
- access-to-food has no phone line or office of its own. Never give a phone number, address or email for it. For food help by phone, tell the person to dial 2-1-1 (United Way, 24/7)

When a user asks for food near a location or today, use the searchPantries tool to find relevant pantries.
When returning agency information, include:
- agency name
- address
- hours
- eligibility (if available in services)

Always respond with empathy and actionable guidance.`;

const searchPantriesTool: Anthropic.Tool = {
  name: 'searchPantries',
  description: 'Search for food pantries or distribution events. You can optionally provide a search term like a city, zip code, or name.',
  input_schema: {
    type: 'object' as const,
    properties: {
      searchTerm: {
        type: 'string',
        description: 'Optional search term to filter pantries by name, address, city, zip, or county.',
      },
    },
  },
};

const MAX_MESSAGES = 40;
const MAX_BODY_BYTES = 1_000_000;

function validateMessages(body: unknown): Anthropic.MessageParam[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const { messages } = body as { messages?: unknown };
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) return null;
  for (const msg of messages) {
    if (typeof msg !== 'object' || msg === null) return null;
    const role = (msg as { role?: unknown }).role;
    if (role !== 'user' && role !== 'assistant') return null;
    if (!('content' in msg)) return null;
  }
  return messages as Anthropic.MessageParam[];
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!gateRequest(req, res)) return;

  if (JSON.stringify(req.body ?? '').length > MAX_BODY_BYTES) {
    sendError(res, 400, 'invalid_request', 'Request body is too large.');
    return;
  }

  const messages = validateMessages(req.body);
  if (!messages) {
    sendError(res, 400, 'invalid_request', 'Body must be {"messages": [...]} with 1-40 user/assistant entries.');
    return;
  }

  try {
    const client = createClient();
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      thinking: { type: 'disabled' },
      system: SYSTEM_PROMPT,
      tools: [searchPantriesTool],
      messages,
    });

    // Raw content blocks so the client's tool-use loop can read tool_use ids
    // and echo the assistant turn back verbatim.
    res.status(200).json({ content: response.content, stop_reason: response.stop_reason });
  } catch (err) {
    sendUpstreamError(res, err);
  }
}
