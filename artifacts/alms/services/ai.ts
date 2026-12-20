/**
 * Optional verification layer: asks Google Gemini whether an OCR candidate is a
 * real donation request and, if so, for the corrected account details.
 *
 * The user supplies their own API key in Settings. Nothing is sent unless AI
 * verification is enabled and a key is present.
 */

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
  memes and ordinary photos are NOT donations.
- If the OCR misread digits, use the image to read the account number correctly.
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
      return {
        ok: false,
        error: `AI request failed (${res.status}): ${bodyText.slice(0, 160)}`,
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
    const aborted = error instanceof Error && error.name === 'AbortError';
    return {
      ok: false,
      error: aborted
        ? 'AI request timed out.'
        : error instanceof Error
          ? error.message
          : String(error),
      tryNextModel: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyDonationWithAi(
  input: AiVerifyInput
): Promise<AiVerifyOutcome> {
  const apiKey = input.apiKey.trim();
  if (!apiKey) {
    return { ok: false, error: 'No AI API key is set.' };
  }

  let lastError = 'AI verification failed.';
  for (const model of MODEL_CANDIDATES) {
    const outcome = await requestWithModel(model, { ...input, apiKey });
    if (outcome.ok) return outcome;
    lastError = outcome.error;
    if (!outcome.tryNextModel) break;
  }

  return { ok: false, error: lastError };
}
