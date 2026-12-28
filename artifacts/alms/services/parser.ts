import type { ParsedDonation } from '@/types/alms';

export const DONATION_KEYWORDS = [
  'donate',
  'donation',
  'donations',
  'charity',
  'sadaqah',
  'zakat',
  'appeal',
  'fundraiser',
  'fundraising',
  'sponsorship',
  'contribution',
  'help',
  'support',
  'account number',
  'acct',
] as const;

/**
 * Explicit donation language. A flyer with this plus a 10-digit account is a
 * donation request even if it also mentions a course or a product.
 */
const EXPLICIT_DONATION_PATTERN =
  /\b(?:donat\w*|charity|charitable|sadaq\w*|zakat?|zakaat|alms|appeal(?:ing)?|fundrais\w*|sponsor\w*|contribut\w*)\b/i;

/** "please help", "help us", "for assistance", "kindly support", ... */
const SUPPORT_INTENT_PATTERN =
  /\b(?:please|pls|kindly)\s+(?:help|support|assist|sponsor|donate|contribute)\b|\b(?:help|support|assist|sponsor)\s+(?:us|him|her|them|this|our|the)\b|\b(?:for|needs?|needed|seeking|request(?:ing)?)\s+(?:assistance|support|help|financial)\b/i;

/**
 * Paid products and services. If one of these appears without explicit
 * donation language, the 10-digit number is a payment account for a course,
 * product or service — not a donation account.
 */
const SALES_PATTERN =
  /\b(?:course|masterclass|master\s+class|bootcamp|seminar|workshop|training|registration|register|enrol+|enroll+|admission|price|pricing|buy|purchase|order|discount|promo|bonus|package|subscription|membership|for\s+sale|product|products|shop|store|business|company|brand|agent|agency|service|services)\b/i;

/**
 * The key guard against false positives: having a bank account number is not
 * enough. The text must actually ask for a donation/help, and must not read
 * like a paid advert.
 */
export function hasDonationIntent(text: string): boolean {
  if (EXPLICIT_DONATION_PATTERN.test(text)) return true;
  if (SALES_PATTERN.test(text)) return false;
  return SUPPORT_INTENT_PATTERN.test(text);
}

interface BankPattern {
  canonical: string;
  patterns: RegExp[];
}

export const NIGERIAN_BANKS: BankPattern[] = [
  { canonical: 'GTBank', patterns: [/\bgt\s*bank\b/i, /\bgtb\b/i, /\bguaranty\s+trust\b/i, /\bgtco\b/i] },
  { canonical: 'Access', patterns: [/\baccess\s*bank\b/i, /\baccess\b/i, /\bdiamond\s*bank\b/i] },
  { canonical: 'Zenith', patterns: [/\bzenith\s*bank\b/i, /\bzenith\b/i] },
  { canonical: 'UBA', patterns: [/\buba\b/i, /\bunited\s+bank\s+for\s+africa\b/i] },
  { canonical: 'First Bank', patterns: [/\bfirst\s*bank\b/i, /\bfbn\b/i] },
  { canonical: 'Opay', patterns: [/\bopay\b/i, /\bo-pay\b/i] },
  { canonical: 'Kuda', patterns: [/\bkuda\s*bank\b/i, /\bkuda\s*mfb\b/i, /\bkuda\b/i] },
  { canonical: 'Palmpay', patterns: [/\bpalm\s*pay\b/i] },
  { canonical: 'Moniepoint', patterns: [/\bmonie\s*point\b/i] },
  { canonical: 'Wema', patterns: [/\bwema\s*bank\b/i, /\bwema\b/i, /\balat\b/i] },
  { canonical: 'Sterling', patterns: [/\bsterling\s*bank\b/i, /\bsterling\b/i] },
  { canonical: 'Fidelity', patterns: [/\bfidelity\s*bank\b/i, /\bfidelity\b/i] },
  { canonical: 'Union', patterns: [/\bunion\s*bank\b/i] },
  { canonical: 'Stanbic', patterns: [/\bstanbic\s*ibtc\b/i, /\bstanbic\b/i] },
  { canonical: 'FCMB', patterns: [/\bfcmb\b/i, /\bfirst\s+city\s+monument\b/i] },
  { canonical: 'Polaris', patterns: [/\bpolaris\s*bank\b/i, /\bpolaris\b/i, /\bskye\s*bank\b/i] },
  { canonical: 'Jaiz', patterns: [/\bjaiz\s*bank\b/i, /\bjaiz\b/i] },
  { canonical: 'Keystone', patterns: [/\bkeystone\s*bank\b/i, /\bkeystone\b/i] },
  { canonical: 'Ecobank', patterns: [/\becobank\b/i, /\beco\s*bank\b/i] },
  { canonical: 'Unity Bank', patterns: [/\bunity\s*bank\b/i] },
  { canonical: 'Heritage', patterns: [/\bheritage\s*bank\b/i, /\bheritage\b/i] },
  { canonical: 'Providus', patterns: [/\bprovidus\s*bank\b/i, /\bprovidus\b/i] },
  { canonical: 'Signature', patterns: [/\bsignature\s*bank\b/i] },
  { canonical: 'Lotus', patterns: [/\blotus\s*bank\b/i] },
  { canonical: 'SunTrust', patterns: [/\bsuntrust\s*bank\b/i, /\bsun\s*trust\b/i] },
  { canonical: 'Globus', patterns: [/\bglobus\s*bank\b/i, /\bglobus\b/i] },
  { canonical: 'Taj', patterns: [/\btaj\s*bank\b/i] },
  { canonical: 'Standard Chartered', patterns: [/\bstandard\s+chartered\b/i] },
  { canonical: 'Citibank', patterns: [/\bcitibank\b/i] },
  { canonical: 'Optimus', patterns: [/\boptimus\s*bank\b/i] },
  { canonical: 'Coronation', patterns: [/\bcoronation\s*bank\b/i] },
  { canonical: 'PremiumTrust', patterns: [/\bpremium\s*trust\b/i] },
];

// Nigerian account numbers are 10 digits, but flyers print them grouped in
// every imaginable way: "0123456789", "0123 4567 89", "012-3456-789".
// Match 10 digits with optional single separators, then strip them.
const ACCOUNT_NUMBER_REGEX = /\d(?:[ \t-]*\d){9}/g;

function lineAround(text: string, index: number): string {
  const start = text.lastIndexOf('\n', Math.max(0, index - 1)) + 1;
  const end = text.indexOf('\n', index);
  return text.slice(start, end === -1 ? text.length : end);
}

// Phone numbers in Nigeria commonly start with 070, 080, 081, 090, 091 (11 digits),
// so a 10-digit match that is part of a longer run is rejected.
function findAccountNumber(text: string): string | null {
  const candidates: { digits: string; index: number }[] = [];

  for (const match of text.matchAll(ACCOUNT_NUMBER_REGEX)) {
    const raw = match[0];
    const start = match.index ?? 0;
    const end = start + raw.length;
    const before = start > 0 ? text[start - 1] : '';
    const after = end < text.length ? text[end] : '';
    if (/\d/.test(before) || /\d/.test(after)) continue;

    const digits = raw.replace(/\D/g, '');
    if (digits.length !== 10) continue;
    candidates.push({ digits, index: start });
  }

  if (candidates.length === 0) return null;

  // Prefer a number that sits on a line mentioning an account or a bank.
  for (const candidate of candidates) {
    const line = lineAround(text, candidate.index);
    if (
      /acc(?:ount|t)?|bank|no\.?|number|opay|kuda|gtb|zenith|uba|access|palmpay|moniepoint|wema|fidelity|union|sterling|polaris|fcmb|stanbic/i.test(
        line
      )
    ) {
      return candidate.digits;
    }
  }

  return candidates[0].digits;
}

function findBankName(text: string): string | null {
  for (const bank of NIGERIAN_BANKS) {
    for (const pattern of bank.patterns) {
      if (pattern.test(text)) {
        return bank.canonical;
      }
    }
  }
  return null;
}

function findMatchedKeywords(text: string): string[] {
  return DONATION_KEYWORDS.filter((keyword) => {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
  });
}

function cleanLine(line: string): string {
  return line.replace(/\s+/g, ' ').trim();
}

function extractAccountName(lines: string[], accountNumber: string, bank: string | null): string {
  // 1. Explicit label on same line: "Account Name: Adaobi Okafor" or "Name - Adaobi Okafor"
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const inlineMatch = line.match(
      /(?:account\s*name|acct\.?\s*name|acc\.?\s*name|beneficiary|name)\s*[:\-–—]?\s*(.+)$/i
    );
    if (inlineMatch && inlineMatch[1]) {
      const candidate = cleanLine(inlineMatch[1])
        .replace(/\b\d{10}\b/g, '')
        .replace(/^[:\-–—\s]+/, '')
        .trim();
      if (candidate.length >= 3 && !/^(number|no\.?|bank)$/i.test(candidate)) {
        return candidate;
      }
      // Value might be on the very next line
      const next = lines[i + 1];
      if (next && !/\b\d{10}\b/.test(next) && next.length >= 3 && next.length <= 60) {
        return cleanLine(next);
      }
    }
  }

  // 2. Fallback: look at lines immediately adjacent to the account number line
  const acctIdx = lines.findIndex((l) => l.includes(accountNumber));
  if (acctIdx !== -1) {
    const neighbors = [lines[acctIdx + 1], lines[acctIdx - 1], lines[acctIdx + 2]].filter(Boolean);
    for (const n of neighbors) {
      const cleaned = cleanLine(n);
      if (
        cleaned.length >= 4 &&
        cleaned.length <= 50 &&
        !/\d{5,}/.test(cleaned) &&
        (!bank || cleaned.toLowerCase() !== bank.toLowerCase()) &&
        /^[A-Za-z][A-Za-z\s.'\-]+$/.test(cleaned)
      ) {
        return cleaned;
      }
    }
  }

  return 'Account holder not detected';
}

function extractAmountNeeded(text: string): string | null {
  // Prefer the requested goal/target; never report the amount already raised.
  const labelled = [
    /(?:target|goal|amount\s+(?:needed|required)|needs?|needed|required)\s*[:\-]?\s*((?:₦|NGN|N)?\s?\d[\d,.]*(?:\s?(?:million|m|k|naira))?)/i,
    /(?:remaining|balance|outstanding)\s*[:\-]?\s*((?:₦|NGN|N)?\s?\d[\d,.]*(?:\s?(?:million|m|k|naira))?)/i,
  ];
  for (const regex of labelled) {
    const match = text.match(regex);
    if (match && match[1]) {
      return cleanLine(match[1]);
    }
  }

  const generic = /(?:₦|NGN|\bN)\s?\d[\d,.]*(?:\s?(?:million|m|k|naira))?|\b\d{1,3}(?:,\d{3})+\s?(?:naira|ngn)\b/gi;
  for (const match of text.matchAll(generic)) {
    const line = lineAround(text, match.index ?? 0);
    if (/\b(?:raised|collected|donated|received|so\s+far|already|total\s+raised)\b/i.test(line)) {
      continue;
    }
    return cleanLine(match[0]);
  }
  return null;
}

function extractCause(lines: string[], accountNumber: string, accountName: string): string {
  const accountNameLower = accountName.toLowerCase();
  const candidates: string[] = [];

  for (const raw of lines) {
    const line = cleanLine(raw);
    if (line.length < 12) continue;
    if (line.includes(accountNumber)) continue;
    if (/^(account|acct|bank|name|beneficiary)\b/i.test(line)) continue;
    if (accountNameLower !== 'account holder not detected' && line.toLowerCase() === accountNameLower) {
      continue;
    }
    candidates.push(line);
  }

  if (candidates.length === 0) {
    return 'Donation request from WhatsApp Status';
  }

  // Pick first meaningful sentence (up to ~140 chars)
  const joined = candidates.slice(0, 2).join(' ');
  const firstSentence = joined.split(/(?<=[.!?])\s+/)[0] || joined;
  if (firstSentence.length > 140) {
    return `${firstSentence.slice(0, 137).trim()}...`;
  }
  return firstSentence;
}

/**
 * Runs 100% on-device with zero network calls.
 * Counts as a donation only when it has a 10-digit account number AND the
 * text actually asks for a donation/help (and does not read like a paid ad).
 */
export function parseDonationText(
  rawText: string,
  options?: { requireDonationIntent?: boolean }
): ParsedDonation | null {
  if (!rawText || rawText.trim().length < 10) return null;

  const accountNumber = findAccountNumber(rawText);
  if (!accountNumber) return null;

  // A bank account number alone is not enough: course fees, product adverts
  // and random documents also contain account numbers. Manual pastes are
  // exempt because the user explicitly chose to add that text.
  const requireIntent = options?.requireDonationIntent ?? true;
  if (requireIntent && !hasDonationIntent(rawText)) return null;

  const bank = findBankName(rawText);
  const matchedKeywords = findMatchedKeywords(rawText);

  const lines = rawText
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((l) => l.length > 0);

  const accountName = extractAccountName(lines, accountNumber, bank);
  const cause = extractCause(lines, accountNumber, accountName);
  const amountNeeded = extractAmountNeeded(rawText);

  return {
    account_number: accountNumber,
    bank: bank ?? 'Nigerian Bank',
    account_name: accountName,
    cause,
    amount_needed: amountNeeded,
    matchedKeywords,
  };
}
