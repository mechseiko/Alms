import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { UpdateModal, type UpdateModalState } from '@/components/UpdateModal';
import { useAlms } from '@/context/AlmsContext';
import { useColors } from '@/hooks/useColors';
import {
  cleanReleaseNotes,
  compareVersions,
  parseVersion,
} from '@/services/version';
import type { ThemePreference, WhatsAppSource } from '@/types/alms';

const GITHUB_RELEASES_API =
  'https://api.github.com/repos/mechseiko/Alms/releases/latest';
const LATEST_APK_URL =
  'https://github.com/mechseiko/Alms/releases/latest/download/alms.apk';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    settings,
    isScanning,
    scanMessage,
    updateSettings,
    requestFolderAccess,
    scanNow,
  } = useAlms();

  const [folderMsg, setFolderMsg] = useState<string | null>(null);
  const [updateVisible, setUpdateVisible] = useState<boolean>(false);
  const [updateState, setUpdateState] = useState<UpdateModalState>({
    kind: 'checking',
  });

  const currentVersion = Constants.expoConfig?.version ?? '1.0.0';

  const handleCheckForUpdates = async () => {
    setUpdateVisible(true);
    setUpdateState({ kind: 'checking' });
    try {
      const res = await fetch(GITHUB_RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) {
        setUpdateState({
          kind: 'error',
          message:
            res.status === 404
              ? 'No published release was found on GitHub yet.'
              : `GitHub returned ${res.status}. Try again in a minute.`,
        });
        return;
      }

      const data = (await res.json()) as {
        tag_name?: string;
        name?: string;
        body?: string;
        assets?: { name: string; browser_download_url: string }[];
      };

      const installed = parseVersion(currentVersion) ?? [0, 0, 0];
      const latest =
        parseVersion(data.tag_name) ?? parseVersion(data.name) ?? null;
      const apk = data.assets?.find((asset) =>
        asset.name.toLowerCase().endsWith('.apk')
      );

      if (!latest) {
        setUpdateState({
          kind: 'error',
          message: 'The latest release has no usable version tag.',
        });
        return;
      }

      if (compareVersions(latest, installed) > 0) {
        setUpdateState({
          kind: 'available',
          currentVersion,
          latestVersion: latest.join('.'),
          releaseName: data.name ?? `v${latest.join('.')}`,
          notes: cleanReleaseNotes(data.body),
          downloadUrl: apk?.browser_download_url ?? LATEST_APK_URL,
        });
      } else {
        setUpdateState({ kind: 'latest', currentVersion });
      }
    } catch {
      setUpdateState({
        kind: 'error',
        message: 'Check your internet connection and try again.',
      });
    }
  };

  const handleSelectSource = async (source: WhatsAppSource) => {
    await updateSettings({ activeSource: source });
    const hasUri =
      source === 'whatsapp_business'
        ? Boolean(settings.whatsappBusinessUri)
        : Boolean(settings.whatsappUri);
    if (!hasUri && Platform.OS === 'android') {
      const res = await requestFolderAccess(source);
      if (!res.granted && res.reason) {
        setFolderMsg(res.reason);
      } else {
        setFolderMsg(null);
      }
    }
  };

  const handleRegrantFolder = async (useFallback = false) => {
    const res = await requestFolderAccess(settings.activeSource, useFallback);
    if (res.granted) {
      setFolderMsg('Folder permission updated and scanned.');
    } else if (res.reason) {
      setFolderMsg(res.reason);
    }
  };

  const activeUri =
    settings.activeSource === 'whatsapp_business'
      ? settings.whatsappBusinessUri
      : settings.whatsappUri;

  const grantedPath = activeUri
    ? decodeURIComponent(activeUri)
        .replace(
          /^content:\/\/com\.android\.externalstorage\.documents\/tree\//,
          ''
        )
        .replace(/^primary:/, '')
    : null;

  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom + 28;

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
    >
      {/* Appearance */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          Appearance
        </Text>
        <View style={styles.segmentRow}>
          {THEME_OPTIONS.map((opt) => {
            const active = settings.themePreference === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => void updateSettings({ themePreference: opt.value })}
                testID={`theme-${opt.value}`}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? colors.primary : colors.muted,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    {
                      color: active
                        ? colors.primaryForeground
                        : colors.foreground,
                    },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* WhatsApp Folder Source */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          WhatsApp Status folder
        </Text>

        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => void handleSelectSource('whatsapp')}
            style={[
              styles.segmentBtn,
              {
                backgroundColor:
                  settings.activeSource === 'whatsapp'
                    ? colors.primary
                    : colors.muted,
              },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                {
                  color:
                    settings.activeSource === 'whatsapp'
                      ? colors.primaryForeground
                      : colors.foreground,
                },
              ]}
            >
              WhatsApp
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleSelectSource('whatsapp_business')}
            style={[
              styles.segmentBtn,
              {
                backgroundColor:
                  settings.activeSource === 'whatsapp_business'
                    ? colors.primary
                    : colors.muted,
              },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                {
                  color:
                    settings.activeSource === 'whatsapp_business'
                      ? colors.primaryForeground
                      : colors.foreground,
                },
              ]}
            >
              WhatsApp Business
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
          {activeUri
            ? 'Folder access granted and persisted.'
            : 'No folder granted yet for this source.'}
        </Text>

        <View style={[styles.pathBox, { backgroundColor: colors.muted }]}>
          <Text style={[styles.pathLabel, { color: colors.mutedForeground }]}>
            Pick this exact folder in the Android picker
          </Text>
          <Text style={[styles.pathText, { color: colors.foreground }]}>
            Android/media/com.whatsapp/WhatsApp/Media/.Statuses
          </Text>
          <Text style={[styles.pathText, { color: colors.mutedForeground }]}>
            WhatsApp Business:
            {'\n'}Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses
          </Text>
          {grantedPath ? (
            <Text style={[styles.pathText, { color: colors.primary }]}>
              Granted: {grantedPath}
            </Text>
          ) : null}
        </View>

        <View style={styles.buttonStack}>
          <Pressable
            onPress={() => void scanNow()}
            disabled={isScanning}
            testID="settings-rescan-btn"
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: colors.primary,
                opacity: pressed || isScanning ? 0.85 : 1,
              },
            ]}
          >
            {isScanning ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <Feather
                name="refresh-cw"
                size={16}
                color={colors.primaryForeground}
              />
            )}
            <Text
              style={[
                styles.primaryBtnText,
                { color: colors.primaryForeground },
              ]}
            >
              {isScanning ? 'Scanning...' : 'Rescan folder now'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleRegrantFolder(false)}
            style={({ pressed }) => [
              styles.outlineBtn,
              { borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Feather name="folder" size={16} color={colors.foreground} />
            <Text style={[styles.outlineBtnText, { color: colors.foreground }]}>
              Choose .Statuses folder
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleRegrantFolder(true)}
            style={({ pressed }) => [
              styles.outlineBtn,
              { borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Feather name="folder-plus" size={16} color={colors.mutedForeground} />
            <Text
              style={[styles.outlineBtnText, { color: colors.mutedForeground }]}
            >
              Fallback: open Media folder
            </Text>
          </Pressable>
        </View>

        {folderMsg || scanMessage ? (
          <Text style={[styles.feedbackText, { color: colors.accentText }]}>
            {folderMsg || scanMessage}
          </Text>
        ) : null}
      </View>

      {/* Auto-delete unsaved items */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Auto-delete unsaved after 3 days
            </Text>
            <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
              Removes unsaved donation copies older than 3 days to save storage. Saved items are never deleted.
            </Text>
          </View>
          <Switch
            value={settings.autoDeleteUnsaved}
            onValueChange={(val) =>
              void updateSettings({ autoDeleteUnsaved: val })
            }
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* App updates via GitHub Releases */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.privacyRow}>
          <Feather name="download-cloud" size={18} color={colors.primary} />
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            App updates
          </Text>
          <View
            style={[styles.versionPill, { backgroundColor: colors.secondary }]}
          >
            <Text
              style={[
                styles.versionPillText,
                { color: colors.secondaryForeground },
              ]}
            >
              v{currentVersion}
            </Text>
          </View>
        </View>
        <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
          Alms checks GitHub Releases and only prompts you when there is
          something newer to install.
        </Text>
        <Pressable
          onPress={() => void handleCheckForUpdates()}
          testID="check-updates-btn"
          style={({ pressed }) => [
            styles.outlineBtn,
            { borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <Feather name="refresh-cw" size={15} color={colors.foreground} />
          <Text style={[styles.outlineBtnText, { color: colors.foreground }]}>
            Check for updates
          </Text>
        </Pressable>
      </View>

      <UpdateModal
        visible={updateVisible}
        state={updateState}
        onClose={() => setUpdateVisible(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  hintText: {
    fontSize: 13,
    lineHeight: 19,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
  },
  buttonStack: {
    gap: 8,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 12,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  outlineBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  feedbackText: {
    fontSize: 13,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  switchInfo: {
    flex: 1,
    gap: 4,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  versionPill: {
    marginLeft: 'auto',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  versionPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pathBox: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  pathLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  pathText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
