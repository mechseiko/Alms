import * as SQLite from 'expo-sqlite';
import type { SQLiteDbLike } from '@/services/sqliteAdapter';

let dbPromise: Promise<SQLiteDbLike | null> | null = null;

export async function openAlmsSQLiteDb(): Promise<SQLiteDbLike | null> {
  if (!dbPromise) {
    dbPromise = (async () => {
      try {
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
            poster_phone TEXT NOT NULL DEFAULT '',
            ai_verified INTEGER NOT NULL DEFAULT 0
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
        // Existing installs predate the AI verified column. SQLite throws if it
        // is already there, which is fine.
        try {
          await db.execAsync(
            'ALTER TABLE donations ADD COLUMN ai_verified INTEGER NOT NULL DEFAULT 0;'
          );
        } catch {
          // column already exists
        }
        return db;
      } catch {
        return null;
      }
    })();
  }
  return dbPromise;
}
