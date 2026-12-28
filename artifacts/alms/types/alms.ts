export type DonationStatus = 'new' | 'later' | 'donated';
export type MediaType = 'image' | 'video' | 'text';
export type WhatsAppSource = 'whatsapp' | 'whatsapp_business';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface DonationRecord {
  id: string;
  file_key: string;
  file_path: string;
  thumbnail_path: string | null;
  type: MediaType;
  ocr_text: string;
  account_number: string;
  bank: string;
  account_name: string;
  cause: string;
  amount_needed: string | null;
  seen_at: number; // unix timestamp ms
  status: DonationStatus;
  saved: boolean;
  note: string;
  poster_phone: string;
  /** True when the AI verification layer confirmed this donation. */
  ai_verified: boolean;
}

export interface DonationGroup {
  account_number: string;
  primary: DonationRecord;
  records: DonationRecord[];
  seenCount: number;
  hasManyPostsWarning: boolean;
  latestSeenAt: number;
  saved: boolean;
  status: DonationStatus;
}

export interface ParsedDonation {
  account_number: string;
  bank: string;
  account_name: string;
  cause: string;
  amount_needed: string | null;
  matchedKeywords: string[];
}

export interface AppSettings {
  whatsappUri: string | null;
  whatsappBusinessUri: string | null;
  activeSource: WhatsAppSource;
  themePreference: ThemePreference;
  autoDeleteUnsaved: boolean;
  onboardingCompleted: boolean;
  lastScannedAt: number | null;
  /** Optional Gemini/Groq verification over the on-device OCR results. */
  aiEnabled: boolean;
  aiApiKey: string;
  /** Set when the user explicitly turns off the key included in the build. */
  aiDisabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  whatsappUri: null,
  whatsappBusinessUri: null,
  activeSource: 'whatsapp',
  themePreference: 'system',
  autoDeleteUnsaved: true,
  onboardingCompleted: false,
  lastScannedAt: null,
  aiEnabled: false,
  aiApiKey: '',
  aiDisabled: false,
};
