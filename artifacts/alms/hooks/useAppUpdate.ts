import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { UpdateModalState } from '@/components/UpdateModal';
import {
  fetchLatestRelease,
  installedVersion,
  PLAY_STORE_URL,
} from '@/services/updates';
import { compareVersions, parseVersion } from '@/services/version';
import { isPlayStoreInstall } from '@/services/installSource';

const SNOOZE_KEY = '@alms/update_snooze_v1';
// "Later" hides this release for two days, then the prompt returns.
const SNOOZE_MS = 2 * 24 * 60 * 60 * 1000;
// Re-check at most every 10 minutes while the app comes back to the foreground,
// so a release published while the app is open is noticed without a restart.
const AUTO_RECHECK_MS = 10 * 60 * 1000;
let lastAutoCheckAt = 0;

interface UpdateSnooze {
  tag: string;
  until: number;
}

export function useAppUpdate(autoCheck: boolean) {
  const [visible, setVisible] = useState<boolean>(false);
  const [state, setState] = useState<UpdateModalState>({ kind: 'checking' });
  const snoozeRef = useRef<UpdateSnooze | null>(null);
  const lastTagRef = useRef<string>('');

  const check = useCallback(async (showWhenCurrent: boolean): Promise<boolean> => {
    if (showWhenCurrent) {
      setState({ kind: 'checking' });
      setVisible(true);
    }

    try {
      const release = await fetchLatestRelease();
      const installedText = installedVersion();
      const installed = parseVersion(installedText) ?? [0, 0, 0];

      if (release.version && compareVersions(release.version, installed) > 0) {
        lastTagRef.current = release.tag;

        const snooze = snoozeRef.current;
        if (
          !showWhenCurrent &&
          snooze &&
          snooze.tag === release.tag &&
          Date.now() < snooze.until
        ) {
          setVisible(false);
          return true;
        }

        const fromPlay = await isPlayStoreInstall();
        setState({
          kind: 'available',
          currentVersion: installedText,
          latestVersion: release.version.join('.'),
          releaseName: release.name,
          notes: release.notes,
          downloadUrl: fromPlay ? PLAY_STORE_URL : release.downloadUrl,
          storeMode: fromPlay,
        });
        setVisible(true);
        return true;
      }

      if (showWhenCurrent) {
        setState({ kind: 'latest', currentVersion: installedText });
        setVisible(true);
      } else {
        setVisible(false);
      }
      return true;
    } catch (error) {
      if (showWhenCurrent) {
        setState({
          kind: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Could not check for updates.',
        });
        setVisible(true);
      } else {
        setVisible(false);
      }
      return false;
    }
  }, []);

  useEffect(() => {
    if (!autoCheck) return;
    let cancelled = false;

    const runAuto = async () => {
      const now = Date.now();
      if (now - lastAutoCheckAt < AUTO_RECHECK_MS) return;
      lastAutoCheckAt = now;

      try {
        const raw = await AsyncStorage.getItem(SNOOZE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as UpdateSnooze;
          snoozeRef.current =
            parsed && typeof parsed.tag === 'string' && typeof parsed.until === 'number'
              ? parsed
              : null;
        } else {
          snoozeRef.current = null;
        }
      } catch {
        snoozeRef.current = null;
      }
      if (cancelled) return;

      const ok = await check(false);
      if (!ok) {
        // Let the next foreground retry instead of waiting the full interval.
        lastAutoCheckAt = 0;
      }
    };

    void runAuto();

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void runAuto();
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [autoCheck, check]);

  const dismiss = useCallback(() => {
    if (state.kind === 'available' && lastTagRef.current) {
      const record: UpdateSnooze = {
        tag: lastTagRef.current,
        until: Date.now() + SNOOZE_MS,
      };
      snoozeRef.current = record;
      void AsyncStorage.setItem(SNOOZE_KEY, JSON.stringify(record)).catch(
        () => undefined
      );
    }
    setVisible(false);
  }, [state]);

  return {
    visible,
    state,
    check,
    dismiss,
  };
}
