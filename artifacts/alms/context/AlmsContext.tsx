import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  clearSeenFiles,
  getAllDonations,
  getSettings,
  insertDonation,
  saveSettings,
  updateDonationNote,
  updateDonationPosterPhone,
  updateSavedByAccount,
  updateStatusByAccount,
} from '@/services/database';
import { isOnDeviceOcrAvailable } from '@/services/ocr';
import { BUILT_IN_AI_KEY } from '@/services/ai';
import { parseDonationText } from '@/services/parser';
import {
  cleanupExpiredUnsavedDonations,
  requestStatusFolderPermission,
  scanGrantedDirectory,
} from '@/services/scanner';
import { ThemePreferenceProvider } from '@/context/ThemeContext';
import type {
  AppSettings,
  DonationGroup,
  DonationRecord,
  DonationStatus,
  ThemePreference,
  WhatsAppSource,
} from '@/types/alms';
import { DEFAULT_SETTINGS } from '@/types/alms';

interface AlmsContextValue {
  isLoaded: boolean;
  donations: DonationRecord[];
  groups: DonationGroup[];
  settings: AppSettings;
  isScanning: boolean;
  scanMessage: string | null;
  scanProgress: { done: number; total: number } | null;
  ocrAvailable: boolean;
  copiedAccount: string | null;
  requestFolderAccess: (
    source: WhatsAppSource,
    useFallback?: boolean
  ) => Promise<{ granted: boolean; reason?: string }>;
  completeOnboardingWithoutFolder: () => Promise<void>;
  scanNow: () => Promise<void>;
  recheckAllStatuses: () => Promise<void>;
  copyAccountNumber: (accountNumber: string) => Promise<void>;
  toggleSaveGroup: (accountNumber: string) => Promise<void>;
  markStatusGroup: (accountNumber: string, status: DonationStatus) => Promise<void>;
  updateNote: (id: string, note: string) => Promise<void>;
  updatePosterPhone: (id: string, phone: string) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  addDonationFromText: (rawText: string) => Promise<{ added: boolean; message: string }>;
  getGroupByRecordId: (id: string) => DonationGroup | undefined;
}

const AlmsContext = createContext<AlmsContextValue | null>(null);

function groupDonations(records: DonationRecord[]): DonationGroup[] {
  const byAccount = new Map<string, DonationRecord[]>();

  for (const rec of records) {
    const existing = byAccount.get(rec.account_number);
    if (existing) {
      existing.push(rec);
    } else {
      byAccount.set(rec.account_number, [rec]);
    }
  }

  const groups: DonationGroup[] = [];
  byAccount.forEach((recs, accountNumber) => {
    const sorted = [...recs].sort((a, b) => b.seen_at - a.seen_at);
    const primary = sorted[0];
    const saved = sorted.some((r) => r.saved);
    const status: DonationStatus = sorted.some((r) => r.status === 'donated')
      ? 'donated'
      : sorted.some((r) => r.status === 'later')
        ? 'later'
        : 'new';

    groups.push({
      account_number: accountNumber,
      primary,
      records: sorted,
      seenCount: sorted.length,
      hasManyPostsWarning: sorted.length >= 5,
      latestSeenAt: primary.seen_at,
      saved,
      status,
    });
  });

  return groups.sort((a, b) => b.latestSeenAt - a.latestSeenAt);
}

export function AlmsProvider({ children }: { children: React.ReactNode }) {
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [scanProgress, setScanProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settingsRef = useRef<AppSettings>(settings);
  const lastAutoScanRef = useRef<number>(0);
  const scanningRef = useRef<boolean>(false);
  const ocrAvailable = useMemo(() => isOnDeviceOcrAvailable(), []);

  const refreshFromDb = useCallback(async () => {
    const all = await getAllDonations();
    setDonations(all);
  }, []);

  const runScanWithSettings = useCallback(
    async (currentSettings: AppSettings) => {
      if (scanningRef.current) return;
      scanningRef.current = true;

      const targetUri =
        currentSettings.activeSource === 'whatsapp_business'
          ? currentSettings.whatsappBusinessUri
          : currentSettings.whatsappUri;

      setIsScanning(true);
      setScanProgress(null);
      try {
        const aiKey =
          currentSettings.aiApiKey.trim() || BUILT_IN_AI_KEY;
        const aiEnabled = currentSettings.aiDisabled
          ? false
          : currentSettings.aiEnabled || Boolean(BUILT_IN_AI_KEY);
        const aiOptions =
          aiEnabled && aiKey ? { apiKey: aiKey } : undefined;
        const result = await scanGrantedDirectory(
          targetUri,
          currentSettings.autoDeleteUnsaved,
          (done, total) => setScanProgress({ done, total }),
          aiOptions
        );
        setScanMessage(result.message);
        const nextSettings: AppSettings = {
          ...currentSettings,
          lastScannedAt: Date.now(),
        };
        setSettings(nextSettings);
        await saveSettings(nextSettings);
        await refreshFromDb();
      } finally {
        scanningRef.current = false;
        setIsScanning(false);
        setScanProgress(null);
      }
    },
    [refreshFromDb]
  );

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Coming back from WhatsApp (after watching a status) should be enough for
  // Alms to pick the new file up, without hunting for the refresh button.
  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;

      const current = settingsRef.current;
      if (!current.onboardingCompleted) return;

      const targetUri =
        current.activeSource === 'whatsapp_business'
          ? current.whatsappBusinessUri
          : current.whatsappUri;
      if (!targetUri) return;

      const now = Date.now();
      if (now - lastAutoScanRef.current < 90_000) return;
      lastAutoScanRef.current = now;
      void runScanWithSettings(current);
    });

    return () => subscription.remove();
  }, [runScanWithSettings]);

  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedSettings, loadedDonations] = await Promise.all([
        getSettings(),
        getAllDonations(),
      ]);
      if (!active) return;

      setSettings(loadedSettings);
      setDonations(loadedDonations);
      setIsLoaded(true);

      if (loadedSettings.autoDeleteUnsaved) {
        const removed = await cleanupExpiredUnsavedDonations();
        if (removed > 0 && active) {
          const refreshed = await getAllDonations();
          if (active) setDonations(refreshed);
        }
      }

      const activeUri =
        loadedSettings.activeSource === 'whatsapp_business'
          ? loadedSettings.whatsappBusinessUri
          : loadedSettings.whatsappUri;
      if (loadedSettings.onboardingCompleted && activeUri) {
        await runScanWithSettings(loadedSettings);
      }
    })();

    return () => {
      active = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [runScanWithSettings]);

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next: AppSettings = { ...settings, ...partial };
      setSettings(next);
      await saveSettings(next);
    },
    [settings]
  );

  const handleThemeChange = useCallback(
    (pref: ThemePreference) => {
      void updateSettings({ themePreference: pref });
    },
    [updateSettings]
  );

  const requestFolderAccess = useCallback(
    async (source: WhatsAppSource, useFallback = false) => {
      const res = await requestStatusFolderPermission(source, useFallback);
      if (res.granted && res.directoryUri) {
        const next: AppSettings = {
          ...settings,
          activeSource: source,
          whatsappUri:
            source === 'whatsapp' ? res.directoryUri : settings.whatsappUri,
          whatsappBusinessUri:
            source === 'whatsapp_business'
              ? res.directoryUri
              : settings.whatsappBusinessUri,
          onboardingCompleted: true,
        };
        setSettings(next);
        await saveSettings(next);
        await runScanWithSettings(next);
        return { granted: true };
      }
      return { granted: false, reason: res.reason };
    },
    [settings, runScanWithSettings]
  );

  const completeOnboardingWithoutFolder = useCallback(async () => {
    const next: AppSettings = {
      ...settings,
      onboardingCompleted: true,
    };
    setSettings(next);
    await saveSettings(next);
  }, [settings]);

  const scanNow = useCallback(async () => {
    await runScanWithSettings(settings);
  }, [runScanWithSettings, settings]);

  const recheckAllStatuses = useCallback(async () => {
    await clearSeenFiles();
    await runScanWithSettings(settings);
  }, [runScanWithSettings, settings]);

  const copyAccountNumber = useCallback(async (accountNumber: string) => {
    await Clipboard.setStringAsync(accountNumber);
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // ignore on web
    }
    setCopiedAccount(accountNumber);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedAccount(null);
    }, 2000);
  }, []);

  const groups = useMemo(() => groupDonations(donations), [donations]);

  const toggleSaveGroup = useCallback(
    async (accountNumber: string) => {
      const group = groups.find((g) => g.account_number === accountNumber);
      const nextSaved = !(group?.saved ?? false);
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {
        // ignore
      }
      await updateSavedByAccount(accountNumber, nextSaved);
      setDonations((prev) =>
        prev.map((d) =>
          d.account_number === accountNumber ? { ...d, saved: nextSaved } : d
        )
      );
    },
    [groups]
  );

  const markStatusGroup = useCallback(
    async (accountNumber: string, status: DonationStatus) => {
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {
        // ignore
      }
      await updateStatusByAccount(accountNumber, status);
      setDonations((prev) =>
        prev.map((d) =>
          d.account_number === accountNumber ? { ...d, status } : d
        )
      );
    },
    []
  );

  const updateNote = useCallback(async (id: string, note: string) => {
    await updateDonationNote(id, note);
    setDonations((prev) =>
      prev.map((d) => (d.id === id ? { ...d, note } : d))
    );
  }, []);

  const updatePosterPhone = useCallback(async (id: string, phone: string) => {
    await updateDonationPosterPhone(id, phone);
    setDonations((prev) =>
      prev.map((d) => (d.id === id ? { ...d, poster_phone: phone } : d))
    );
  }, []);

  const addDonationFromText = useCallback(
    async (rawText: string): Promise<{ added: boolean; message: string }> => {
      const parsed = parseDonationText(rawText, {
        requireDonationIntent: false,
      });
      if (!parsed) {
        return {
          added: false,
          message:
            'No donation detected. Make sure the text includes a 10-digit Nigerian account number and a bank name or donation keyword.',
        };
      }
      const record: DonationRecord = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        file_key: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file_path: '',
        thumbnail_path: null,
        type: 'text',
        ocr_text: rawText.trim(),
        account_number: parsed.account_number,
        bank: parsed.bank,
        account_name: parsed.account_name,
        cause: parsed.cause,
        amount_needed: parsed.amount_needed,
        seen_at: Date.now(),
        status: 'new',
        saved: false,
        note: '',
        poster_phone: '',
        ai_verified: false,
      };
      await insertDonation(record);
      await refreshFromDb();
      return {
        added: true,
        message: `Detected ${parsed.bank} · ${parsed.account_number}`,
      };
    },
    [refreshFromDb]
  );

  const getGroupByRecordId = useCallback(
    (id: string) => {
      return groups.find(
        (g) => g.primary.id === id || g.records.some((r) => r.id === id)
      );
    },
    [groups]
  );

  const value = useMemo<AlmsContextValue>(
    () => ({
      isLoaded,
      donations,
      groups,
      settings,
      isScanning,
      scanMessage,
      scanProgress,
      ocrAvailable,
      copiedAccount,
      requestFolderAccess,
      completeOnboardingWithoutFolder,
      scanNow,
      recheckAllStatuses,
      copyAccountNumber,
      toggleSaveGroup,
      markStatusGroup,
      updateNote,
      updatePosterPhone,
      updateSettings,
      addDonationFromText,
      getGroupByRecordId,
    }),
    [
      isLoaded,
      donations,
      groups,
      settings,
      isScanning,
      scanMessage,
      scanProgress,
      ocrAvailable,
      copiedAccount,
      requestFolderAccess,
      completeOnboardingWithoutFolder,
      scanNow,
      recheckAllStatuses,
      copyAccountNumber,
      toggleSaveGroup,
      markStatusGroup,
      updateNote,
      updatePosterPhone,
      updateSettings,
      addDonationFromText,
      getGroupByRecordId,
    ]
  );

  return (
    <ThemePreferenceProvider
      themePreference={settings.themePreference}
      onChangePreference={handleThemeChange}
    >
      <AlmsContext.Provider value={value}>{children}</AlmsContext.Provider>
    </ThemePreferenceProvider>
  );
}

export function useAlms(): AlmsContextValue {
  const ctx = useContext(AlmsContext);
  if (!ctx) {
    throw new Error('useAlms must be used inside AlmsProvider');
  }
  return ctx;
}
