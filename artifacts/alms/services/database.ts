import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AppSettings,
  DonationRecord,
  DonationStatus,
} from '@/types/alms';
import { DEFAULT_SETTINGS } from '@/types/alms';

const WEB_DONATIONS_KEY = '@alms/donations_v1';
const WEB_SEEN_KEY = '@alms/seen_files_v1';
const WEB_SETTINGS_KEY = '@alms/settings_v1';

interface SQLiteDbLike {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: (string | number | null)[]): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T | null>;
}

let sqliteDbPromise: Promise<SQLiteDbLike | null> | null = null;

async function getSQLiteDb(): Promise<SQLiteDbLike | null> {
  if (Platform.OS === 'web') {
    return null;
  }
  if (!sqliteDbPromise) {
    sqliteDbPromise = (async () => {
      try {
        const SQLite = await import('expo-sqlite');
        const db = (await SQLite.openDatabaseAsync('alms.db')) as unknown as SQLiteDbLike;
        await db.execAsync(`
          PRAGMA journal_mode = WAL;
          CREATE TABLE IF NOT EXISTS donations (
            id TEXT PRIMARY KEY NOT NULL,
            file_key TEXT NOT NULL,
            file_path TEXT NOT NULL,
            thumbnail_path TEXT,
            type TEXT NOT NULL,
            ocr_text TEXT NOT NULL,
            account_number TEXT NOT NULL,
            bank TEXT NOT NULL,
            account_name TEXT NOT NULL,
            cause TEXT NOT NULL,
            amount_needed TEXT,
            seen_at INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'new',
            saved INTEGER NOT NULL DEFAULT 0,
            note TEXT NOT NULL DEFAULT '',
            poster_phone TEXT NOT NULL DEFAULT ''
          );
          CREATE INDEX IF NOT EXISTS idx_donations_account ON donations (account_number);
          CREATE INDEX IF NOT EXISTS idx_donations_seen_at ON donations (seen_at DESC);
          CREATE TABLE IF NOT EXISTS seen_files (
            file_key TEXT PRIMARY KEY NOT NULL,
            seen_at INTEGER NOT NULL
          );
          CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL
          );
        `);
        return db;
      } catch {
        return null;
      }
    })();
  }
  return sqliteDbPromise;
}

interface DonationRow {
  id: string;
  file_key: string;
  file_path: string;
  thumbnail_path: string | null;
  type: string;
  ocr_text: string;
  account_number: string;
  bank: string;
  account_name: string;
  cause: string;
  amount_needed: string | null;
  seen_at: number;
  status: string;
  saved: number;
  note: string;
  poster_phone: string;
}

function mapRow(row: DonationRow): DonationRecord {
  return {
    id: row.id,
    file_key: row.file_key,
    file_path: row.file_path,
    thumbnail_path: row.thumbnail_path ?? null,
    type: (row.type as DonationRecord['type']) || 'image',
    ocr_text: row.ocr_text,
    account_number: row.account_number,
    bank: row.bank,
    account_name: row.account_name,
    cause: row.cause,
    amount_needed: row.amount_needed ?? null,
    seen_at: Number(row.seen_at),
    status: (row.status as DonationStatus) || 'new',
    saved: Boolean(row.saved),
    note: row.note ?? '',
    poster_phone: row.poster_phone ?? '',
  };
}

async function readWebDonations(): Promise<DonationRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(WEB_DONATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DonationRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeWebDonations(records: DonationRecord[]): Promise<void> {
  await AsyncStorage.setItem(WEB_DONATIONS_KEY, JSON.stringify(records));
}

export async function getAllDonations(): Promise<DonationRecord[]> {
  const db = await getSQLiteDb();
  if (!db) {
    const items = await readWebDonations();
    return items.sort((a, b) => b.seen_at - a.seen_at);
  }
  const rows = await db.getAllAsync<DonationRow>(
    'SELECT * FROM donations ORDER BY seen_at DESC'
  );
  return rows.map(mapRow);
}

export async function insertDonation(record: DonationRecord): Promise<void> {
  const db = await getSQLiteDb();
  if (!db) {
    const items = await readWebDonations();
    const filtered = items.filter((d) => d.id !== record.id);
    await writeWebDonations([record, ...filtered]);
    return;
  }
  await db.runAsync(
    `INSERT OR REPLACE INTO donations (
      id, file_key, file_path, thumbnail_path, type, ocr_text,
      account_number, bank, account_name, cause, amount_needed,
      seen_at, status, saved, note, poster_phone
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    record.id,
    record.file_key,
    record.file_path,
    record.thumbnail_path,
    record.type,
    record.ocr_text,
    record.account_number,
    record.bank,
    record.account_name,
    record.cause,
    record.amount_needed,
    record.seen_at,
    record.status,
    record.saved ? 1 : 0,
    record.note,
    record.poster_phone
  );
}

export async function updateStatusByAccount(
  accountNumber: string,
  status: DonationStatus
): Promise<void> {
  const db = await getSQLiteDb();
  if (!db) {
    const items = await readWebDonations();
    const updated = items.map((d) =>
      d.account_number === accountNumber ? { ...d, status } : d
    );
    await writeWebDonations(updated);
    return;
  }
  await db.runAsync(
    'UPDATE donations SET status = ? WHERE account_number = ?',
    status,
    accountNumber
  );
}

export async function updateSavedByAccount(
  accountNumber: string,
  saved: boolean
): Promise<void> {
  const db = await getSQLiteDb();
  if (!db) {
    const items = await readWebDonations();
    const updated = items.map((d) =>
      d.account_number === accountNumber ? { ...d, saved } : d
    );
    await writeWebDonations(updated);
    return;
  }
  await db.runAsync(
    'UPDATE donations SET saved = ? WHERE account_number = ?',
    saved ? 1 : 0,
    accountNumber
  );
}

export async function updateDonationNote(id: string, note: string): Promise<void> {
  const db = await getSQLiteDb();
  if (!db) {
    const items = await readWebDonations();
    const updated = items.map((d) => (d.id === id ? { ...d, note } : d));
    await writeWebDonations(updated);
    return;
  }
  await db.runAsync('UPDATE donations SET note = ? WHERE id = ?', note, id);
}

export async function updateDonationPosterPhone(
  id: string,
  posterPhone: string
): Promise<void> {
  const db = await getSQLiteDb();
  if (!db) {
    const items = await readWebDonations();
    const updated = items.map((d) =>
      d.id === id ? { ...d, poster_phone: posterPhone } : d
    );
    await writeWebDonations(updated);
    return;
  }
  await db.runAsync(
    'UPDATE donations SET poster_phone = ? WHERE id = ?',
    posterPhone,
    id
  );
}

export async function deleteUnsavedOlderThan(cutoffMs: number): Promise<string[]> {
  const db = await getSQLiteDb();
  if (!db) {
    const items = await readWebDonations();
    const toRemove = items.filter((d) => !d.saved && d.seen_at < cutoffMs);
    const keep = items.filter((d) => d.saved || d.seen_at >= cutoffMs);
    await writeWebDonations(keep);
    return toRemove.map((d) => d.file_path).filter(Boolean);
  }
  const stale = await db.getAllAsync<{ file_path: string }>(
    'SELECT file_path FROM donations WHERE saved = 0 AND seen_at < ?',
    cutoffMs
  );
  await db.runAsync(
    'DELETE FROM donations WHERE saved = 0 AND seen_at < ?',
    cutoffMs
  );
  return stale.map((r) => r.file_path).filter(Boolean);
}

export async function isFileSeen(fileKey: string): Promise<boolean> {
  const db = await getSQLiteDb();
  if (!db) {
    try {
      const raw = await AsyncStorage.getItem(WEB_SEEN_KEY);
      const list = raw ? (JSON.parse(raw) as string[]) : [];
      return list.includes(fileKey);
    } catch {
      return false;
    }
  }
  const row = await db.getFirstAsync<{ file_key: string }>(
    'SELECT file_key FROM seen_files WHERE file_key = ?',
    fileKey
  );
  return Boolean(row);
}

export async function markFileSeen(fileKey: string): Promise<void> {
  const db = await getSQLiteDb();
  const now = Date.now();
  if (!db) {
    try {
      const raw = await AsyncStorage.getItem(WEB_SEEN_KEY);
      const list = raw ? (JSON.parse(raw) as string[]) : [];
      if (!list.includes(fileKey)) {
        list.push(fileKey);
        await AsyncStorage.setItem(WEB_SEEN_KEY, JSON.stringify(list));
      }
    } catch {
      // ignore
    }
    return;
  }
  await db.runAsync(
    'INSERT OR IGNORE INTO seen_files (file_key, seen_at) VALUES (?, ?)',
    fileKey,
    now
  );
}

export async function getSettings(): Promise<AppSettings> {
  const db = await getSQLiteDb();
  if (!db) {
    try {
      const raw = await AsyncStorage.getItem(WEB_SETTINGS_KEY);
      if (!raw) return DEFAULT_SETTINGS;
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    'settings_json'
  );
  if (!row) return DEFAULT_SETTINGS;
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(row.value) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getSQLiteDb();
  const serialized = JSON.stringify(settings);
  if (!db) {
    await AsyncStorage.setItem(WEB_SETTINGS_KEY, serialized);
    return;
  }
  await db.runAsync(
    'INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)',
    'settings_json',
    serialized
  );
}
