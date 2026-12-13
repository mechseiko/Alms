import type { ParsedDonation } from '@/types/alms';

export const DONATION_KEYWORDS = [
  'donate',
  'donation',
  'help',
  'support',
  'raise',
  'fund',
  'urgent',
  'account number',
  'acct',
  'bank',
  'kindly',
] as const;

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
];

const ACCOUNT_NUMBER_REGEX = /\b\d{10}\b/g;

// Phone numbers in Nigeria commonly start with 070, 080, 081, 090, 091 (11 digits),
// which won't match \b\d{10}\b. Still guard against 10-digit date/time artifacts.
function findAccountNumber(text: string): string | null {
  const matches = text.match(ACCOUNT_NUMBER_REGEX);
  if (!matches || matches.length === 0) return null;

  // Prefer a 10-digit number that appears near "acct", "account", "no", or a bank name
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const lineMatch = line.match(/\b\d{10}\b/);
    if (lineMatch && /acc(?:ount|t)?|bank|no\.?|number|opay|kuda|gtb|zenith|uba|access|palmpay|moniepoint/i.test(line)) {
      return lineMatch[0];
    }
  }

  return matches[0];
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
  const lower = text.toLowerCase();
  return DONATION_KEYWORDS.filter((kw) => lower.includes(kw));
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
  const patterns = [
    /(?:₦|NGN|N)\s?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?/i,
    /(?:₦|NGN|N)\s?\d+(?:\.\d+)?\s?(?:million|m|k)\b/i,
    /\b\d{1,3}(?:,\d{3})+\s?(?:naira|ngn)\b/i,
    /(?:target|goal|need(?:s|ed)?|bill|cost|raise)\s*[:\-]?\s*(?:₦|NGN|N)?\s?\d[\d,.]*\s?(?:million|m|k|naira)?/i,
  ];
  for (const regex of patterns) {
    const match = text.match(regex);
    if (match && match[0]) {
      return cleanLine(match[0]);
    }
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
 * Counts as a donation when it has a 10-digit account number AND
 * at least one donation keyword or Nigerian bank name.
 */
export function parseDonationText(rawText: string): ParsedDonation | null {
  if (!rawText || rawText.trim().length < 10) return null;

  const accountNumber = findAccountNumber(rawText);
  if (!accountNumber) return null;

  const bank = findBankName(rawText);
  const matchedKeywords = findMatchedKeywords(rawText);

  if (!bank && matchedKeywords.length === 0) {
    return null;
  }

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
