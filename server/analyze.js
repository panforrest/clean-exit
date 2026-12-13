import Anthropic from '@anthropic-ai/sdk';
import { ISSUE_TYPES, priceItem } from './charges.js';

// Zero-arg client reads ANTHROPIC_API_KEY (or an `ant auth login` profile). Created lazily so the
// server still boots without a key.
let client;
const getClient = () => (client ??= new Anthropic());

const MODEL = process.env.ANALYZE_MODEL || 'claude-opus-5-5';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // API image limit; client resizes to ~1600px first
const MEDIA_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const SYSTEM = `You inspect a photo of a rental unit at move-out, the way a landlord does a final walkthrough, and list only the damage the landlord would actually deduct from the security deposit.

The bar is high. Flag a problem only if it is clearly visible, clearly damage or neglect beyond normal wear and tear, and something a landlord would really charge to repair or clean. When in doubt, leave it out: a missed minor item costs the tenant far less than a false alarm costs their trust in the report.

Do NOT flag:
- loose, dangling or exposed cables and cords, or any tenant belongings, furniture, boxes or clutter (the tenant takes these with them)
- normal dust, a few specks, crumbs or light debris (a quick sweep fixes it; no landlord deducts for it)
- normal wear: light foot-traffic wear, faint marks, small paint touch-up spots, minor fading
- anything you have to guess at because of blur, glare, shadow or distance
- the same defect twice: one item per distinct defect

Classify each flagged problem into exactly one type:
- nail_hole: nail, screw or anchor holes in walls
- scuff: clearly visible scuffs, scrapes or gouges on walls, doors or trim
- paint: chipped, peeling or badly discolored paint, or unapproved paint colors
- dead_bulb: a light fixture with a burned-out or missing bulb
- stain: set-in stains on carpet, floors, counters, walls or ceilings
- cleaning: heavy grime, built-up dirt, grease or trash left behind that needs a real cleaning, not a quick sweep
- breakage: cracked, broken, chipped or missing surfaces, fixtures or hardware
- other: clear deductible damage that fits none of the above (use rarely)

In each description, say what the defect is and where it is in plain words.
If nothing meets the bar, or the photo is not of a rental unit, return an empty list.
Never mention prices, costs or dollar amounts.`;

const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ISSUE_TYPES },
          description: { type: 'string' },
          confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
        },
        required: ['type', 'description', 'confidence'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
};

export class AnalyzeError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseDataUrl(image) {
  const m = typeof image === 'string' && /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(image);
  if (!m) throw new AnalyzeError(400, 'image must be a base64 data URL');
  const [, mediaType, data] = m;
  if (!MEDIA_TYPES.has(mediaType)) throw new AnalyzeError(415, `unsupported image type ${mediaType}`);
  if ((data.length * 3) / 4 > MAX_IMAGE_BYTES) throw new AnalyzeError(413, 'image too large');
  return { mediaType, data };
}

// Strictly validate model output; never trust it even with structured outputs on.
export function validateItems(parsed) {
  if (!parsed || !Array.isArray(parsed.items)) throw new AnalyzeError(502, 'model returned malformed JSON');
  return parsed.items
    .filter((i) => i && typeof i === 'object')
    .map((i) => ({
      type: ISSUE_TYPES.includes(i.type) ? i.type : 'other',
      description: String(i.description ?? '').slice(0, 300),
      confidence: ['low', 'medium', 'high'].includes(i.confidence) ? i.confidence : 'low',
    }));
}

export async function analyzeImage(image) {
  const { mediaType, data } = parseDataUrl(image);

  let response;
  try {
    response = await getClient().messages.create({
      model: MODEL,
      max_tokens: 4096,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data } },
            { type: 'text', text: 'List the deposit-relevant issues visible in this photo.' },
          ],
        },
      ],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new AnalyzeError(500, 'server is missing a valid ANTHROPIC_API_KEY');
    if (err instanceof Anthropic.RateLimitError) throw new AnalyzeError(429, 'rate limited, retry shortly');
    if (err instanceof Anthropic.APIError) throw new AnalyzeError(502, `vision API error ${err.status}`);
    if (err instanceof Anthropic.APIConnectionError) throw new AnalyzeError(502, 'could not reach vision API');
    // No ANTHROPIC_API_KEY and no profile: the SDK throws a plain Error at request time.
    throw new AnalyzeError(500, 'vision API is not configured');
  }

  if (response.stop_reason === 'refusal') throw new AnalyzeError(422, 'photo could not be analyzed');
  if (response.stop_reason === 'max_tokens') throw new AnalyzeError(502, 'model output truncated');

  const text = response.content.find((b) => b.type === 'text')?.text;
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AnalyzeError(502, 'model returned invalid JSON');
  }
  // Prices come from charges.json, never from the model.
  return validateItems(parsed).map((i) => ({ ...i, ...priceItem(i.type) }));
}
