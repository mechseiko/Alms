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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useAlms } from '@/context/AlmsContext';
import { useColors } from '@/hooks/useColors';
import type { ThemePreference, WhatsAppSource } from '@/types/alms';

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
