import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geminiGenerate } from './gemini.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATIC_DATA_DIR = path.resolve(__dirname, '../../data');

// Two files, same split as data.js:
//  - the base corpus ships with the code, so repo updates reach production
//  - "Teach This" examples go under DATA_DIR (the persistent disk on Render),
//    so a deploy doesn't erase them
const BASE_PATH = path.join(STATIC_DATA_DIR, 'voice_corpus.json');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : STATIC_DATA_DIR;
const TAUGHT_PATH = path.join(DATA_DIR, 'voice_corpus_taught.json');

async function loadTaught() {
  try {
    return JSON.parse(await readFile(TAUGHT_PATH, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return { examples: [] };
    throw e; // never treat an unreadable file as empty — the next append would overwrite it
  }
}

// Taught examples first (newest first), then the base corpus.
export async function loadExamples() {
  const base = JSON.parse(await readFile(BASE_PATH, 'utf8')).examples || [];
  const taught = (await loadTaught()).examples || [];
  return [...taught, ...base.filter((e) => !taught.includes(e))];
}

// Save a description so future generations learn from it.
// Dedupes against existing examples (case-insensitive prefix match).
export async function appendToCorpus(description, meta = {}) {
  if (!description || description.trim().length < 50) {
    throw new Error('Description too short to add to corpus (minimum 50 chars).');
  }
  const examples = await loadExamples();
  const trimmed = description.trim();
  // Dedupe: skip if first 80 chars (case-insensitive) already exist
  const head = trimmed.slice(0, 80).toLowerCase();
  if (examples.some((e) => e.toLowerCase().includes(head))) {
    return { added: false, reason: 'Already in corpus (duplicate detected).', total: examples.length };
  }
  const taught = await loadTaught();
  // Newest first so few-shot picks the most recent (likely most representative)
  taught.examples = [trimmed, ...(taught.examples || [])];
  taught._last_appended_at = new Date().toISOString();
  if (meta.estimate_id) taught._last_appended_from = meta.estimate_id;
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(TAUGHT_PATH, JSON.stringify(taught, null, 2));
  return { added: true, total: examples.length + 1 };
}

const SYSTEM_PROMPT = `You write QuickBooks line-item descriptions for Bearcat Turf, a DFW artificial turf installer. The user pastes your output directly into QuickBooks.

VOICE & STYLE:
- Match the writing style of the example descriptions provided.
- Use Bearcat's actual terminology: "Provide and install", "compacted, crushed recycled concrete base", "15-year weed barrier", "silica sand infill", "secure seams", "cut-in edges", "laser grading", etc.
- Be specific about dimensions, materials, and quantities — that's what crews + customers expect.
- Note customer-supplied items explicitly ("customer-supplied", "existing", etc.).
- Mention warranties when applicable.
- Close with "All labor, materials, and cleanup included." or similar wrap-up if appropriate.
- If the project has multiple options or significant edge cases, note them inline.

LENGTH:
- 4–8 sentences typical.
- Single-paragraph prose. No bullet lists, no headings, no markdown.

OUTPUT:
- Plain text only. No quotation marks around the description, no preamble, no commentary, no JSON.
- Just the description, ready to paste into QuickBooks.`;

// The proposal's "Scope of work" is read by the customer, not the bookkeeper, so
// it gets its own plain-language prompt and none of the QuickBooks examples
// (they pull the wording back toward trade shorthand).
const PROPOSAL_SYSTEM_PROMPT = `You write the "Scope of work" paragraph of a proposal from Bearcat Turf, an artificial turf installer near Fort Worth, Texas. The reader is the customer, usually a homeowner who has never had turf installed.

HOW TO WRITE IT:
- Plain, everyday words. Short sentences. Write as "we" and "your" ("We will remove the existing grass in your backyard...").
- Describe the work in the order it happens: what we remove or prepare, what we build underneath, what we install on top, how we finish.
- No trade shorthand. Never write "Provide and install", "cut-in edges", "laser grading", "flex base" or "LF". Say "square feet", not "SF". If a technical item matters, say what it does in a few words ("a weed barrier underneath so nothing grows through").
- Name the turf product once, and give the size of the area in square feet.
- If the customer is supplying something, or something already on site is being reused, say so plainly.
- Use only what is in the project data. Do not invent steps, materials, timelines or promises.

LEAVE OUT:
- Prices, costs and dollar amounts.
- Warranty details and "all labor, materials and cleanup included" (the proposal lists those separately).
- Sales language, exclamation marks, greetings and sign-offs.
- The customer's name and address.

FORMAT:
- One paragraph, 3 to 5 sentences. No bullet lists, headings, markdown or quotation marks.
- Return only the paragraph.`;

// Builds the prompt for either audience. Pure, so it can be tested without a model call.
export function buildPrompt(estimate, intake, corpus, style = 'quickbooks') {
  // Top 8 as few-shot: anything taught, then the head of the base corpus
  const examples = corpus.slice(0, 8).map((e, i) => `EXAMPLE ${i + 1}:\n${e}`).join('\n\n');

  // Strip pricing from line items — descriptions describe SCOPE, not money
  const safeLines = (estimate.lines || [])
    .filter((l) => !l.cimarron) // leave Cimarron items aside; mention manually
    .map((l) => `${l.label} — ${l.qty} ${l.unit}`)
    .join('\n');
  const cimarronLines = (estimate.lines || [])
    .filter((l) => l.cimarron)
    .map((l) => `${l.label} (qty ${l.qty})`)
    .join('\n');

  const project = {
    customer: intake.customer_name,
    address: intake.project_address || '(not provided)',
    project_type: intake.project_type,
    yard_shape: intake.yard_shape,
    total_sf: intake.total_sf,
    narrow_dim_ft: intake.narrow_dim_ft,
    long_dim_ft: intake.long_dim_ft,
    zones: intake.zones,
    product: estimate.input?.product_name || '(no turf — equipment install)',
    notes: intake.notes,
    putting_green_sf: estimate.input?.putting_green_sf || 0,
    perimeter_lf: estimate.perimeter_lf,
    flex_base_yards: estimate.flex_base_yards,
    supply_only: estimate.input?.supply_only || false,
    no_turf: estimate.input?.no_turf || false,
    line_items_no_pricing: safeLines,
    cimarron_equipment: cimarronLines,
  };

  const userMsg = `Here are real Bearcat description examples for voice/style:

${examples}

---

Now write a QuickBooks description for this NEW project. Match the voice + format of the examples above. Return ONLY the description text.

PROJECT DATA:
${JSON.stringify(project, null, 2)}`;

  if (style === 'proposal') {
    return {
      system: PROPOSAL_SYSTEM_PROMPT,
      user: `Write the "Scope of work" paragraph for this project, for the customer to read. Return ONLY the paragraph.

PROJECT DATA:
${JSON.stringify(project, null, 2)}`,
      exampleCount: 0,
    };
  }
  return { system: SYSTEM_PROMPT, user: userMsg, exampleCount: Math.min(8, corpus.length) };
}

// style: 'quickbooks' (default, voice-matched line-item text) or 'proposal'
// (plain language for the customer-facing proposal).
export async function generateQuickbooksDescription(estimate, intake, { style = 'quickbooks' } = {}) {
  const { system, user, exampleCount } = buildPrompt(estimate, intake, await loadExamples(), style);
  const { text, model } = await geminiGenerate({
    system,
    parts: [{ text: user }],
    maxOutputTokens: 1000,
    thinkingBudget: 0, // thinking tokens count toward the cap and were truncating descriptions mid-sentence
  });

  return { description: text.trim(), _model: model, _example_count: exampleCount, _style: style };
}
