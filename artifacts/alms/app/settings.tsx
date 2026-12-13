import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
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
import { useAlms } from '@/context/AlmsContext';
import { useColors } from '@/hooks/useColors';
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
    ocrAvailable,
    updateSettings,
    requestFolderAccess,
    scanNow,
  } = useAlms();

  const [folderMsg, setFolderMsg] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState<boolean>(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateDownloadUrl, setUpdateDownloadUrl] = useState<string | null>(
    null
  );

  const currentVersion = Constants.expoConfig?.version ?? '1.0.0';

  const handleCheckForUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    setUpdateDownloadUrl(null);
    try {
      const res = await fetch(GITHUB_RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) {
        setUpdateMsg('No published release found yet. Check back after the first build finishes.');
        return;
      }
      const data = (await res.json()) as {
        tag_name?: string;
        assets?: { name: string; browser_download_url: string }[];
      };
      const tag = data.tag_name ?? 'latest';
      const apkAsset = data.assets?.find((a) => a.name.endsWith('.apk'));
      const downloadUrl = apkAsset?.browser_download_url ?? LATEST_APK_URL;
      setUpdateDownloadUrl(downloadUrl);
      setUpdateMsg(`Latest release available: ${tag} (installed: v${currentVersion}).`);
    } catch {
      setUpdateMsg('Could not check GitHub Releases right now. Make sure you are online.');
    } finally {
      setCheckingUpdate(false);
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
            App updates (v{currentVersion})
          </Text>
        </View>
        <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
          Check GitHub Releases for a newer Android APK build.
        </Text>
        <View style={styles.buttonStack}>
          <Pressable
            onPress={() => void handleCheckForUpdates()}
            disabled={checkingUpdate}
            style={({ pressed }) => [
              styles.outlineBtn,
              {
                borderColor: colors.border,
                opacity: pressed || checkingUpdate ? 0.75 : 1,
              },
            ]}
          >
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Feather name="refresh-cw" size={15} color={colors.foreground} />
            )}
            <Text style={[styles.outlineBtnText, { color: colors.foreground }]}>
              {checkingUpdate ? 'Checking...' : 'Check for updates'}
            </Text>
          </Pressable>

          {updateDownloadUrl ? (
            <Pressable
              onPress={() => void Linking.openURL(updateDownloadUrl)}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: colors.accent,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Feather
                name="download"
                size={16}
                color={colors.accentForeground}
              />
              <Text
                style={[
                  styles.primaryBtnText,
                  { color: colors.accentForeground },
                ]}
              >
                Download latest APK
              </Text>
            </Pressable>
          ) : null}
        </View>
        {updateMsg ? (
          <Text style={[styles.feedbackText, { color: colors.accentText }]}>
            {updateMsg}
          </Text>
        ) : null}
      </View>

      {/* On-device status & privacy */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.privacyRow}>
          <Feather name="shield" size={18} color={colors.primary} />
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            On-device privacy
          </Text>
        </View>
        <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
          OCR engine: {ocrAvailable ? 'ML Kit ready on this device' : 'Requires installed Android APK (not Expo Go)'}
        </Text>
        <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
          Everything runs locally on your phone. Alms has no login, uploads nothing, and never initiates payments.
        </Text>
      </View>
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
});
