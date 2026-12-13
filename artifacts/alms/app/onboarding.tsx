import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { AlmsLogo } from '@/components/AlmsLogo';
import { useAlms } from '@/context/AlmsContext';
import { useColors } from '@/hooks/useColors';
import type { WhatsAppSource } from '@/types/alms';

export default function OnboardingScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { requestFolderAccess, completeOnboardingWithoutFolder } = useAlms();

  const [loadingSource, setLoadingSource] = useState<WhatsAppSource | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showFallback, setShowFallback] = useState<boolean>(false);

  const handleGrant = async (source: WhatsAppSource, useFallback = false) => {
    setLoadingSource(source);
    setErrorMsg(null);
    const res = await requestFolderAccess(source, useFallback);
    setLoadingSource(null);

    if (res.granted) {
      router.replace('/(tabs)');
      return;
    }

    setErrorMsg(res.reason || 'Folder access was not granted.');
    if (Platform.OS === 'android') {
      setShowFallback(true);
    }
  };

  const handlePreviewContinue = async () => {
    await completeOnboardingWithoutFolder();
    router.replace('/(tabs)');
  };

  const topPad = Platform.OS === 'web' ? 67 : insets.top + 24;
  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom + 24;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: topPad,
          paddingBottom: bottomPad,
        },
      ]}
    >
      <View style={styles.hero}>
        <AlmsLogo size={88} withTile />
        <Text style={[styles.appName, { color: colors.foreground }]}>Alms</Text>
        <Text style={[styles.lead, { color: colors.mutedForeground }]}>
          Alms needs access to your WhatsApp Status folder to find donation flyers you have already watched — everything stays on your phone.
        </Text>

        <View
          style={[
            styles.pathBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.pathLabel, { color: colors.mutedForeground }]}>
            Choose this folder in the picker
          </Text>
          <Text style={[styles.pathText, { color: colors.foreground }]}>
            Android/media/com.whatsapp/WhatsApp/Media/.Statuses
          </Text>
          <Text style={[styles.pathHint, { color: colors.mutedForeground }]}>
            Open a status in WhatsApp first, then come back here. WhatsApp
            Business keeps its statuses in com.whatsapp.w4b.
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={() => void handleGrant('whatsapp')}
          disabled={loadingSource !== null}
          testID="allow-whatsapp-btn"
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              backgroundColor: colors.primary,
              opacity: pressed || loadingSource !== null ? 0.85 : 1,
            },
          ]}
        >
          <Feather name="folder" size={18} color={colors.primaryForeground} />
          <Text
            style={[
              styles.primaryBtnText,
              { color: colors.primaryForeground },
            ]}
          >
            {loadingSource === 'whatsapp' ? 'Opening folder...' : 'Allow access'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => void handleGrant('whatsapp_business')}
          disabled={loadingSource !== null}
          testID="allow-business-btn"
          style={({ pressed }) => [
            styles.secondaryBtn,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: pressed || loadingSource !== null ? 0.8 : 1,
            },
          ]}
        >
          <Feather name="briefcase" size={17} color={colors.foreground} />
          <Text
            style={[styles.secondaryBtnText, { color: colors.foreground }]}
          >
            {loadingSource === 'whatsapp_business'
              ? 'Opening folder...'
              : 'Use WhatsApp Business'}
          </Text>
        </Pressable>

        {errorMsg ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: colors.accentSoft,
                borderColor: colors.accent,
              },
            ]}
          >
            <Text style={[styles.noticeText, { color: colors.accentText }]}>
              {errorMsg}
            </Text>
            {showFallback ? (
              <Pressable
                onPress={() => void handleGrant('whatsapp', true)}
                style={styles.fallbackLink}
              >
                <Text
                  style={[
                    styles.fallbackLinkText,
                    { color: colors.primary },
                  ]}
                >
                  Try opening WhatsApp/Media folder instead
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {Platform.OS !== 'android' ? (
          <Pressable
            onPress={() => void handlePreviewContinue()}
            testID="continue-preview-btn"
            style={({ pressed }) => [
              styles.skipBtn,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.skipText, { color: colors.primary }]}>
              Continue to app preview
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.footer}>
        <Feather name="lock" size={14} color={colors.mutedForeground} />
        <Text style={[styles.footerText, { color: colors.mutedForeground }]}>
          No login. No uploads. Alms never moves money.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },
  hero: {
    alignItems: 'center',
    marginTop: 44,
    gap: 14,
  },
  appName: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.6,
    marginTop: 6,
  },
  lead: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    maxWidth: 320,
  },
  pathBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 5,
    marginTop: 6,
    width: '100%',
    maxWidth: 360,
  },
  pathLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  pathText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  pathHint: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  actions: {
    gap: 12,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 54,
    borderRadius: 14,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
  noticeBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 18,
  },
  fallbackLink: {
    paddingVertical: 2,
  },
  fallbackLinkText: {
    fontSize: 13,
    fontWeight: '700',
  },
  skipBtn: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footerText: {
    fontSize: 13,
  },
});
