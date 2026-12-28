/**
 * Optional verification layer over the on-device OCR.
 *
 * - In Settings the owner can paste a Gemini key or a Groq key (auto-detected:
 *   keys starting with "gsk_" use Groq, others use Google Gemini).
 * - A build-time key can be baked in for all users without them entering
 *   anything: EXPO_PUBLIC_ALMS_AI_KEY (GitHub secret ALMS_AI_KEY).
 * Nothing is sent unless verification is enabled and a key exists.
 */

export { BUILT_IN_AI_KEY } from './ai-key';

export interface AiDonationVerdict {
  isDonation: boolean;
  accountNumber: string;
  bank: string;
  accountName: string;
  cause: string;
  amountNeeded: string;
}

export type AiVerifyOutcome =
  | { ok: true; verdict: AiDonationVerdict }
  | { ok: false; error: string };

export interface AiVerifyInput {
  apiKey: string;
  ocrText: string;
  imageBase64?: string | null;
  imageMimeType?: string | null;
}

const MODEL_CANDIDATES = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-flash-latest',
];

// Groq is OpenAI-compatible and free-tier friendly; text only (no image input).
// Model availability varies by account, so the list from /models is consulted
// and these are only preferences.
const GROQ_PREFERRED_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
];

const AI_PROMPT = `You verify donation requests for an Android app called Alms.
The input is a WhatsApp Status in Nigeria: an OCR transcript and, when available,
the status image.

Decide whether this is a genuine REQUEST FOR DONATIONS: someone asking people to
send money to a Nigerian bank account (10-digit NUBAN) for a cause such as
medical bills, school fees, bereavement, food, mosque/church projects, etc.
If yes, extract the account details.

Rules:
- isDonation is true ONLY when there is a clear appeal for financial help AND a
  usable 10-digit Nigerian bank account number (NUBAN). If either is missing or
  uncertain, isDonation is false.
- NEVER treat an 11-digit Nigerian phone number (070/080/081/090/091...) or a
  short code as an account number. Account numbers are exactly 10 digits.
- Adverts, sales, giveaways, jobs, POS/agent adverts, religious quotes, news,
  memes and ordinary photos are NOT donations. Paid courses, trainings,
  masterclasses, registration fees, products and services are NOT donations,
  even when they show a bank account to pay.
- If the OCR misread digits, use the image to read the account number correctly.
- amountNeeded must be the appeal's TARGET or the amount still needed
  (e.g. "Target N350M", "Needed N100,000", "Remaining N289M").
- NEVER use the amount already raised, collected, donated or received
  ("Raised N61M", "So far...", "Total raised..."). If both appear, use the
  target/goal. If only a raised total is shown, return "" for amountNeeded.
- cause is a short plain description of the cause or project (about 10 words),
  not an address or phone number. accountName is the beneficiary name only if
  the flyer states it.
- Return only JSON with these keys:
  {"isDonation": boolean, "accountNumber": string, "bank": string,
   "accountName": string, "cause": string, "amountNeeded": string}
  Use empty strings for unknown fields. accountNumber must be exactly 10 digits
  when isDonation is true.`;

function extractJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
}

function normalizeVerdict(raw: Record<string, unknown>): AiDonationVerdict {
  const isDonation =
    raw.isDonation === true ||
    (typeof raw.isDonation === 'string' &&
      raw.isDonation.toLowerCase() === 'true');
  return {
    isDonation,
    accountNumber: asString(raw.accountNumber),
    bank: asString(raw.bank),
    accountName: asString(raw.accountName),
    cause: asString(raw.cause),
    amountNeeded: asString(raw.amountNeeded),
  };
}

function httpAiError(status: number): string {
  if (status === 401 || status === 403) return 'AI key rejected';
  if (status === 404) return 'AI model unavailable';
  if (status === 429) return 'AI quota reached, try again later';
  if (status >= 500) return 'AI service temporarily unavailable';
  return 'AI request failed';
}

function networkAiError(error: unknown): string {
  if (error instanceof Error && error.name === 'AbortError') {
    return 'request timed out';
  }
  const message = error instanceof Error ? error.message : String(error);
  if (
    /network request failed|failed to fetch|unknownhost|unable to resolve|no address|socket|offline|connect/i.test(
      message
    )
  ) {
    return 'no internet connection';
  }
  if (/timeout|timed out/i.test(message)) return 'request timed out';
  return 'AI service unavailable';
}

/** Turns any AI failure into one short sentence fragment for the UI. */
export function simplifyAiError(message: string): string {
  if (!message) return 'AI check unavailable';
  const lower = message.toLowerCase();
  if (
    /network request failed|failed to fetch|unknownhost|unable to resolve|no address|socket|offline|no internet/.test(
      lower
    )
  ) {
    return 'no internet connection';
  }
  if (/timeout|timed out|abort/.test(lower)) return 'request timed out';
  if (/401|403|invalid api key|key rejected|api key/.test(lower)) {
    return 'AI key rejected';
  }
  if (/429|rate limit|quota/.test(lower)) return 'AI quota reached, try again later';
  if (/404|model/.test(lower)) return 'AI model unavailable';
  return 'AI check unavailable';
}

async function requestWithModel(
  model: string,
  input: AiVerifyInput
): Promise<{ ok: true; verdict: AiDonationVerdict } | { ok: false; error: string; tryNextModel: boolean }> {
  const parts: Record<string, unknown>[] = [{ text: AI_PROMPT }];
  if (input.imageBase64) {
    parts.push({
      inlineData: {
        mimeType: input.imageMimeType || 'image/jpeg',
        data: input.imageBase64,
      },
    });
  }
  parts.push({
    text: `OCR transcript:\n${input.ocrText.trim() || '(no text detected)'}`,
  });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    input.apiKey
  )}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 512,
          responseMimeType: 'application/json',
        },
      }),
    });

    const bodyText = await res.text();

    if (!res.ok) {
      const notFound = res.status === 404 || /not found|not supported/i.test(bodyText);
      console.warn(`[alms-ai] HTTP ${res.status}: ${bodyText.slice(0, 200)}`);
      return {
        ok: false,
        error: httpAiError(res.status),
        tryNextModel: notFound,
      };
    }

    let parsed: any;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      return { ok: false, error: 'AI returned an unreadable response.', tryNextModel: false };
    }

    const text: string =
      parsed?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part?.text ?? '')
        .join('') ?? '';

    const json = extractJsonObject(text);
    if (!json) {
      return { ok: false, error: 'AI did not return JSON.', tryNextModel: false };
    }

    return { ok: true, verdict: normalizeVerdict(json) };
  } catch (error) {
    return {
      ok: false,
      error: networkAiError(error),
      tryNextModel: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function requestGroq(
  model: string,
  input: AiVerifyInput
): Promise<
  | { ok: true; verdict: AiDonationVerdict }
  | { ok: false; error: string; tryNextModel: boolean }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${input.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        messages: [
          { role: 'system', content: AI_PROMPT },
          {
            role: 'user',
            content: `OCR transcript:\n${
              input.ocrText.trim() || '(no text detected)'
            }`,
          },
        ],
      }),
    });

    const bodyText = await res.text();
    if (!res.ok) {
      const notFound =
        res.status === 404 ||
        /model.*(does not exist|not found|decommissioned)|not supported/i.test(
          bodyText
        );
      console.warn(`[alms-ai] HTTP ${res.status}: ${bodyText.slice(0, 200)}`);
      return {
        ok: false,
        error: httpAiError(res.status),
        tryNextModel: notFound,
      };
    }

    let parsed: any;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      return {
        ok: false,
        error: 'AI returned an unreadable response.',
        tryNextModel: false,
      };
    }

    const text: string = parsed?.choices?.[0]?.message?.content ?? '';
    const json = extractJsonObject(text);
    if (!json) {
      return { ok: false, error: 'AI did not return JSON.', tryNextModel: false };
    }

    return { ok: true, verdict: normalizeVerdict(json) };
  } catch (error) {
    return {
      ok: false,
      error: networkAiError(error),
      tryNextModel: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGroqModels(
  apiKey: string
): Promise<{ models: string[]; error?: string }> {
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return { models: [], error: httpAiError(res.status) };
    const data = (await res.json()) as { data?: { id?: string }[] };
    return {
      models: (data.data ?? [])
        .map((model) => model?.id)
        .filter((id): id is string => typeof id === 'string'),
    };
  } catch (error) {
    return { models: [], error: networkAiError(error) };
  }
}

function chooseGroqModels(available: string[]): string[] {
  const blocked = /(whisper|tts|guard|embed|moderation|rerank|safety|prompt)/i;
  const usable = available.filter((id) => !blocked.test(id));
  const preferred = GROQ_PREFERRED_MODELS.filter((id) => usable.includes(id));
  const rest = usable.filter((id) => !preferred.includes(id));
  // A short list keeps failures fast if every model is rejected.
  return Array.from(new Set([...preferred, ...rest])).slice(0, 6);
}

export async function verifyDonationWithAi(
  input: AiVerifyInput
): Promise<AiVerifyOutcome> {
  const apiKey = input.apiKey.trim();
  if (!apiKey) {
    return { ok: false, error: 'No AI API key is set.' };
  }

  const useGroq = apiKey.startsWith('gsk_');
  let models: string[];
  if (useGroq) {
    const listing = await fetchGroqModels(apiKey);
    if (
      listing.error &&
      (listing.error === 'no internet connection' ||
        listing.error === 'AI key rejected')
    ) {
      return { ok: false, error: listing.error };
    }
    const chosen =
      listing.models.length > 0 ? chooseGroqModels(listing.models) : [];
    models = chosen.length > 0 ? chosen : GROQ_PREFERRED_MODELS;
  } else {
    models = MODEL_CANDIDATES;
  }
  const request = useGroq ? requestGroq : requestWithModel;

  let lastError = 'AI verification failed.';
  for (const model of models) {
    const outcome = await request(model, { ...input, apiKey });
    if (outcome.ok) return outcome;
    lastError = outcome.error;
    if (!outcome.tryNextModel) break;
  }

  return { ok: false, error: lastError };
}
