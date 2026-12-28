import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { UpdateModal, type UpdateModalState } from '@/components/UpdateModal';
import { useAlms } from '@/context/AlmsContext';
import { useColors } from '@/hooks/useColors';
import { diagnoseOcr } from '@/services/scanner';
import { BUILT_IN_AI_KEY } from '@/services/ai';
import { isPlayStoreInstall } from '@/services/installSource';
import { PLAY_STORE_URL } from '@/services/updates';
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
    recheckAllStatuses,
  } = useAlms();

  const [folderMsg, setFolderMsg] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [testingOcr, setTestingOcr] = useState<boolean>(false);
  const [ocrTest, setOcrTest] = useState<string | null>(null);
  const [updateVisible, setUpdateVisible] = useState<boolean>(false);
  const [updateState, setUpdateState] = useState<UpdateModalState>({
    kind: 'checking',
  });
  const [aiKeyDraft, setAiKeyDraft] = useState<string>(settings.aiApiKey ?? '');
  const builtInAi = Boolean(BUILT_IN_AI_KEY);

  useEffect(() => {
    setAiKeyDraft(settings.aiApiKey ?? '');
  }, [settings.aiApiKey]);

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
        const fromPlay = await isPlayStoreInstall();
        setUpdateState({
          kind: 'available',
          currentVersion,
          latestVersion: latest.join('.'),
          releaseName: data.name ?? `v${latest.join('.')}`,
          notes: cleanReleaseNotes(data.body),
          downloadUrl: fromPlay
            ? PLAY_STORE_URL
            : apk?.browser_download_url ?? LATEST_APK_URL,
          storeMode: fromPlay,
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

  const handleRecheckAll = async () => {
    setOcrTest(null);
    await recheckAllStatuses();
  };

  const handleTestOcr = async () => {
    setTestingOcr(true);
    setOcrTest(null);
    try {
      const diag = await diagnoseOcr(activeUri);
      if (!diag.moduleAvailable) {
        setOcrTest('ML Kit text recognition is missing in this build.');
        return;
      }
      if (diag.samples.length === 0) {
        setOcrTest('No status photos in the granted folder to test.');
        return;
      }
      setOcrTest(
        diag.samples
          .map(
            (sample, index) =>
              `#${index + 1} ${
                sample.error
                  ? `ERROR: ${sample.error}`
                  : sample.text.trim().slice(0, 160) || '(no text recognised)'
              }`
          )
          .join('\n\n')
      );
    } catch (error) {
      setOcrTest(error instanceof Error ? error.message : 'Test failed.');
    } finally {
      setTestingOcr(false);
    }
  };

  const handleShare = async () => {
    try {
      const link = (await isPlayStoreInstall())
        ? PLAY_STORE_URL
        : LATEST_APK_URL;
      await Share.share({
        message: `Alms — finds donation requests in your WhatsApp Statuses and keeps the account details ready to copy.\n${link}`,
      });
    } catch {
      // dismissed
    }
  };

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

      {/* Missed a status / OCR self-test */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.privacyRow}>
          <Feather name="search" size={18} color={colors.primary} />
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            Missed a status?
          </Text>
        </View>
        <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
          Each status is only read once. Re-checking clears that memory and runs
          text recognition over every status again.
        </Text>

        <Pressable
          onPress={() => void handleRecheckAll()}
          disabled={isScanning}
          testID="recheck-all-btn"
          style={({ pressed }) => [
            styles.outlineBtn,
            {
              borderColor: colors.border,
              opacity: pressed || isScanning ? 0.75 : 1,
            },
          ]}
        >
          {isScanning ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Feather name="rotate-ccw" size={15} color={colors.foreground} />
          )}
          <Text style={[styles.outlineBtnText, { color: colors.foreground }]}>
            {isScanning ? 'Working…' : 'Re-check every status'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => void handleTestOcr()}
          disabled={testingOcr}
          testID="test-ocr-btn"
          style={({ pressed }) => [
            styles.outlineBtn,
            {
              borderColor: colors.border,
              opacity: pressed || testingOcr ? 0.75 : 1,
            },
          ]}
        >
          {testingOcr ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Feather name="eye" size={15} color={colors.foreground} />
          )}
          <Text style={[styles.outlineBtnText, { color: colors.foreground }]}>
            {testingOcr ? 'Reading a status…' : 'Test text recognition'}
          </Text>
        </Pressable>

        {ocrTest ? (
          <View style={[styles.testBox, { backgroundColor: colors.muted }]}>
            <Text
              style={[styles.testText, { color: colors.secondaryForeground }]}
            >
              {ocrTest}
            </Text>
          </View>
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

      {/* How to use */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Pressable
          onPress={() => setGuideOpen((open) => !open)}
          style={styles.privacyRow}
        >
          <Feather name="help-circle" size={18} color={colors.primary} />
          <Text
            style={[
              styles.sectionTitle,
              { color: colors.foreground, flex: 1 },
            ]}
          >
            How to use
          </Text>
          <Feather
            name={guideOpen ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={colors.mutedForeground}
          />
        </Pressable>

        {guideOpen ? (
          <View style={styles.guide}>
            <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
              1. Open a donation status in WhatsApp (photo or video) so it is
              saved to your phone.
            </Text>
            <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
              2. Open Alms. It reads the status and keeps the account details.
            </Text>
            <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
              3. Tap the account number to copy it, then paste it into your bank
              app.
            </Text>
            <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
              Text-only statuses leave no file behind — use the + button and
              paste the text instead.
            </Text>
          </View>
        ) : null}
      </View>

      {/* Share / privacy */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Pressable onPress={() => void handleShare()} style={styles.linkRow}>
          <Feather name="share-2" size={17} color={colors.foreground} />
          <Text style={[styles.linkText, { color: colors.foreground }]}>
            Share Alms
          </Text>
        </Pressable>
        <Pressable
          onPress={() =>
            void Linking.openURL('https://alms-mechseiko.replit.app')
          }
          style={styles.linkRow}
        >
          <Feather name="shield" size={17} color={colors.foreground} />
          <Text style={[styles.linkText, { color: colors.foreground }]}>
            Privacy policy
          </Text>
        </Pressable>
      </View>

      {/* AI verification (optional) */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.privacyRow}>
          <Feather name="cpu" size={18} color={colors.primary} />
          <Text
            style={[
              styles.sectionTitle,
              { color: colors.foreground, flex: 1 },
            ]}
          >
            AI verification
          </Text>
          <Switch
            value={builtInAi ? !settings.aiDisabled : settings.aiEnabled}
            onValueChange={(val) =>
              void updateSettings(
                builtInAi ? { aiDisabled: !val } : { aiEnabled: val }
              )
            }
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
        <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
          {builtInAi
            ? 'AI verification is included in this build. Turn it off to keep everything on-device. When on, status images and OCR text may be sent to the AI provider to confirm donations and fill the card details.'
            : 'Optional. Sends status images and their OCR text to Gemini or Groq to confirm they are real donation requests and to correct account details. Needs internet and an API key.'}
        </Text>
        {builtInAi && settings.aiDisabled ? (
          <Text style={[styles.feedbackText, { color: colors.accentText }]}>
            AI verification is off. Donations are checked on-device only and
            marked Unverified.
          </Text>
        ) : null}
        {!builtInAi ? (
          <>
            <TextInput
              value={aiKeyDraft}
              onChangeText={setAiKeyDraft}
              onBlur={() => void updateSettings({ aiApiKey: aiKeyDraft.trim() })}
              placeholder="Paste Gemini or Groq API key"
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              testID="ai-key-input"
              style={[
                styles.aiInput,
                {
                  backgroundColor: colors.muted,
                  borderColor: colors.border,
                  color: colors.foreground,
                },
              ]}
            />
            <Pressable
              onPress={() =>
                void Linking.openURL('https://aistudio.google.com/app/apikey')
              }
              style={({ pressed }) => [
                styles.outlineBtn,
                { borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Feather name="key" size={15} color={colors.foreground} />
              <Text style={[styles.outlineBtnText, { color: colors.foreground }]}>
                Get a free Gemini API key
              </Text>
            </Pressable>
            {settings.aiEnabled && !settings.aiApiKey.trim() ? (
              <Text style={[styles.feedbackText, { color: colors.accentText }]}>
                Add a key to start verifying with AI.
              </Text>
            ) : null}
          </>
        ) : null}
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
  aiInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    fontSize: 14,
  },
  testBox: {
    borderRadius: 10,
    padding: 10,
  },
  testText: {
    fontSize: 12,
    lineHeight: 17,
  },
  guide: {
    gap: 6,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  linkText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
