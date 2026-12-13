import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { UpdateModalState } from '@/components/UpdateModal';
import { fetchLatestRelease, installedVersion } from '@/services/updates';
import { compareVersions, parseVersion } from '@/services/version';

const DISMISSED_KEY = '@alms/dismissed_update_tag';

// The automatic check should happen once per app launch, not every time the
// Today tab remounts (tab switches would otherwise hit the GitHub API).
let autoCheckedThisSession = false;

/**
 * Update check shared by the Today screen (automatic) and Settings (manual).
 * Automatically it stays invisible unless GitHub has a newer build, and it
 * remembers the tag you dismissed so it does not nag on every launch.
 */
export function useAppUpdate(autoCheck: boolean) {
  const [visible, setVisible] = useState<boolean>(false);
  const [state, setState] = useState<UpdateModalState>({ kind: 'checking' });
  const dismissedRef = useRef<string | null>(null);
  const lastTagRef = useRef<string>('');

  const check = useCallback(async (showWhenCurrent: boolean) => {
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

        if (!showWhenCurrent && dismissedRef.current === release.tag) {
          setVisible(false);
          return;
        }

        setState({
          kind: 'available',
          currentVersion: installedText,
          latestVersion: release.version.join('.'),
          releaseName: release.name,
          notes: release.notes,
          downloadUrl: release.downloadUrl,
        });
        setVisible(true);
        return;
      }

      if (showWhenCurrent) {
        setState({ kind: 'latest', currentVersion: installedText });
        setVisible(true);
      } else {
        setVisible(false);
      }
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
    }
  }, []);

  useEffect(() => {
    if (!autoCheck || autoCheckedThisSession) return;
    autoCheckedThisSession = true;

    (async () => {
      try {
        dismissedRef.current = await AsyncStorage.getItem(DISMISSED_KEY);
      } catch {
        dismissedRef.current = null;
      }
      await check(false);
    })();
  }, [autoCheck, check]);

  const dismiss = useCallback(() => {
    if (state.kind === 'available' && lastTagRef.current) {
      dismissedRef.current = lastTagRef.current;
      void AsyncStorage.setItem(DISMISSED_KEY, lastTagRef.current).catch(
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
