import React, { useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAlms } from '@/context/AlmsContext';
import { useColors } from '@/hooks/useColors';

function normalizePhoneForWhatsApp(input: string): string {
  const digits = input.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export default function DonationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const {
    getGroupByRecordId,
    copiedAccount,
    copyAccountNumber,
    toggleSaveGroup,
    markStatusGroup,
    updateNote,
    updatePosterPhone,
  } = useAlms();

  const group = id ? getGroupByRecordId(id) : undefined;

  const [noteDraft, setNoteDraft] = useState<string>(group?.primary.note ?? '');
  const [phoneDraft, setPhoneDraft] = useState<string>(
    group?.primary.poster_phone ?? ''
  );
  const [galleryMsg, setGalleryMsg] = useState<string | null>(null);

  if (!group) {
    return (
      <View
        style={[
          styles.notFound,
          { backgroundColor: colors.background },
        ]}
      >
        <Feather name="alert-circle" size={28} color={colors.mutedForeground} />
        <Text style={[styles.notFoundText, { color: colors.foreground }]}>
          Donation not found
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backPill, { backgroundColor: colors.primary }]}
        >
          <Text style={{ color: colors.primaryForeground, fontWeight: '700' }}>
            Go back
          </Text>
        </Pressable>
      </View>
    );
  }

  const { primary } = group;
  const mediaUri = primary.file_path || primary.thumbnail_path || null;
  const isCopied = copiedAccount === group.account_number;
  const isDonated = group.status === 'donated';
  const isLater = group.status === 'later';

  const handleSaveToGallery = async () => {
    if (Platform.OS === 'web') {
      setGalleryMsg('Saving to gallery is available on Android/iOS.');
      return;
    }
    if (!primary.file_path) {
      setGalleryMsg('This item was added from text and has no media file.');
      return;
    }
    try {
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Allow gallery access to save this flyer.');
        return;
      }
      await MediaLibrary.saveToLibraryAsync(primary.file_path);
      setGalleryMsg('Saved to your gallery.');
    } catch {
      setGalleryMsg('Could not save media to gallery.');
    }
  };

  const handleShare = async () => {
    if (Platform.OS === 'web') {
      await copyAccountNumber(group.account_number);
      setGalleryMsg('Account number copied to clipboard.');
      return;
    }
    try {
      const available = await Sharing.isAvailableAsync();
      if (available && primary.file_path) {
        await Sharing.shareAsync(primary.file_path, {
          dialogTitle: `${primary.bank} - ${group.account_number}`,
        });
      } else {
        await copyAccountNumber(group.account_number);
        setGalleryMsg('Account number copied to share.');
      }
    } catch {
      setGalleryMsg('Could not open share sheet.');
    }
  };

  const handleOpenWhatsAppChat = async () => {
    const normalized = normalizePhoneForWhatsApp(phoneDraft);
    if (!normalized) {
      Alert.alert(
        'Enter a phone number',
        'Type the poster phone number first (e.g. 08012345678 or 2348012345678).'
      );
      return;
    }
    await updatePosterPhone(primary.id, phoneDraft.trim());
    const url = `https://wa.me/${normalized}`;
    await Linking.openURL(url);
  };

  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom + 28;

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
      keyboardShouldPersistTaps="handled"
    >
      {/* Full flyer image / video preview */}
      {mediaUri ? (
        <View
          style={[
            styles.mediaBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Image
            source={{ uri: mediaUri }}
            style={styles.mediaImage}
            contentFit="contain"
          />
          {primary.type === 'video' ? (
            <View
              style={[
                styles.videoBadge,
                { backgroundColor: colors.brandTeal },
              ]}
            >
              <Feather name="video" size={13} color="#FFFFFF" />
              <Text style={styles.videoBadgeText}>Video status frame</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Badges & 5+ warning */}
      <View style={styles.badgesRow}>
        <View
          style={[
            styles.badge,
            {
              backgroundColor: primary.ai_verified
                ? colors.primary
                : colors.badgeUnverifiedBg,
            },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              {
                color: primary.ai_verified
                  ? colors.primaryForeground
                  : colors.badgeUnverifiedText,
              },
            ]}
          >
            {primary.ai_verified ? 'Verified' : 'Unverified'}
          </Text>
        </View>
        {group.seenCount > 1 ? (
          <View style={[styles.badge, { backgroundColor: colors.secondary }]}>
            <Text
              style={[styles.badgeText, { color: colors.secondaryForeground }]}
            >
              Seen {group.seenCount} times
            </Text>
          </View>
        ) : null}
      </View>

      {group.hasManyPostsWarning ? (
        <View
          style={[
            styles.warningBanner,
            { backgroundColor: colors.accentSoft, borderColor: colors.accent },
          ]}
        >
          <Feather name="alert-triangle" size={16} color={colors.accentText} />
          <Text style={[styles.warningText, { color: colors.accentText }]}>
            Many posts, verify before sending
          </Text>
        </View>
      ) : null}

      {/* Account details card */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.causeText, { color: colors.mutedForeground }]}>
          {primary.cause}
        </Text>
        <Text style={[styles.bankText, { color: colors.foreground }]}>
          {primary.bank}
        </Text>
        <Text style={[styles.nameText, { color: colors.foreground }]}>
          {primary.account_name}
        </Text>

        {primary.amount_needed ? (
          <Text style={[styles.amountText, { color: colors.accentText }]}>
            Amount needed: {primary.amount_needed}
          </Text>
        ) : null}

        <View
          style={[
            styles.accountRow,
            { backgroundColor: colors.muted, borderColor: colors.border },
          ]}
        >
          <Text
            selectable
            style={[
              styles.accountNumber,
              {
                color: colors.foreground,
                fontFamily: Platform.select({
                  ios: 'Menlo',
                  android: 'monospace',
                  default: 'monospace',
                }),
              },
            ]}
          >
            {group.account_number}
          </Text>
          <Pressable
            onPress={() => void copyAccountNumber(group.account_number)}
            style={({ pressed }) => [
              styles.copyBtn,
              {
                backgroundColor: isCopied ? colors.accent : colors.primary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Feather
              name={isCopied ? 'check' : 'copy'}
              size={16}
              color={
                isCopied ? colors.accentForeground : colors.primaryForeground
              }
            />
            <Text
              style={[
                styles.copyBtnText,
                {
                  color: isCopied
                    ? colors.accentForeground
                    : colors.primaryForeground,
                },
              ]}
            >
              {isCopied ? 'Copied' : 'Copy number'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.statusActions}>
          <Pressable
            onPress={() => void toggleSaveGroup(group.account_number)}
            style={[
              styles.actionChip,
              {
                backgroundColor: group.saved ? colors.accentSoft : colors.muted,
                borderColor: group.saved ? colors.accent : 'transparent',
              },
            ]}
          >
            <Feather
              name="bookmark"
              size={15}
              color={group.saved ? colors.accentText : colors.mutedForeground}
            />
            <Text
              style={[
                styles.actionChipText,
                { color: group.saved ? colors.accentText : colors.foreground },
              ]}
            >
              {group.saved ? 'Saved' : 'Save'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() =>
              void markStatusGroup(
                group.account_number,
                isDonated ? 'new' : 'donated'
              )
            }
            style={[
              styles.actionChip,
              {
                backgroundColor: isDonated ? colors.secondary : colors.muted,
                borderColor: isDonated ? colors.primary : 'transparent',
              },
            ]}
          >
            <Feather
              name="check-circle"
              size={15}
              color={isDonated ? colors.primary : colors.mutedForeground}
            />
            <Text
              style={[
                styles.actionChipText,
                { color: isDonated ? colors.primary : colors.foreground },
              ]}
            >
              {isDonated ? 'Donated' : 'Mark as donated'}
            </Text>
          </Pressable>

          {!isDonated ? (
            <Pressable
              onPress={() =>
                void markStatusGroup(
                  group.account_number,
                  isLater ? 'new' : 'later'
                )
              }
              style={[
                styles.actionChip,
                {
                  backgroundColor: isLater ? colors.accentSoft : colors.muted,
                },
              ]}
            >
              <Feather
                name="clock"
                size={15}
                color={isLater ? colors.accentText : colors.mutedForeground}
              />
              <Text
                style={[
                  styles.actionChipText,
                  { color: isLater ? colors.accentText : colors.foreground },
                ]}
              >
                Later
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Media actions: Save to gallery & Share */}
      <View style={styles.mediaActionsRow}>
        <Pressable
          onPress={() => void handleSaveToGallery()}
          style={({ pressed }) => [
            styles.mediaActionBtn,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Feather name="download" size={16} color={colors.foreground} />
          <Text style={[styles.mediaActionText, { color: colors.foreground }]}>
            Save to gallery
          </Text>
        </Pressable>

        <Pressable
          onPress={() => void handleShare()}
          style={({ pressed }) => [
            styles.mediaActionBtn,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Feather name="share-2" size={16} color={colors.foreground} />
          <Text style={[styles.mediaActionText, { color: colors.foreground }]}>
            Share
          </Text>
        </Pressable>
      </View>

      {galleryMsg ? (
        <Text style={[styles.helperMsg, { color: colors.primary }]}>
          {galleryMsg}
        </Text>
      ) : null}

      {/* Open WhatsApp chat (wa.me) from optional manual poster number */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          Message poster
        </Text>
        <Text style={[styles.sectionHint, { color: colors.mutedForeground }]}>
          WhatsApp caches have no sender info. Type the poster's number to open a chat.
        </Text>
        <View style={styles.phoneRow}>
          <TextInput
            value={phoneDraft}
            onChangeText={setPhoneDraft}
            onBlur={() => void updatePosterPhone(primary.id, phoneDraft.trim())}
            keyboardType="phone-pad"
            placeholder="0801 234 5678"
            placeholderTextColor={colors.mutedForeground}
            style={[
              styles.phoneInput,
              {
                backgroundColor: colors.muted,
                borderColor: colors.border,
                color: colors.foreground,
              },
            ]}
          />
          <Pressable
            onPress={() => void handleOpenWhatsAppChat()}
            style={({ pressed }) => [
              styles.chatBtn,
              {
                backgroundColor: colors.primary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Feather
              name="message-circle"
              size={16}
              color={colors.primaryForeground}
            />
            <Text
              style={[styles.chatBtnText, { color: colors.primaryForeground }]}
            >
              Open chat
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Personal Note */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          Note
        </Text>
        <TextInput
          value={noteDraft}
          onChangeText={(val) => {
            setNoteDraft(val);
            void updateNote(primary.id, val);
          }}
          multiline
          placeholder="Add a reminder (e.g. posted by cousin, verify before sending)..."
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.noteInput,
            {
              backgroundColor: colors.muted,
              borderColor: colors.border,
              color: colors.foreground,
            },
          ]}
        />
      </View>

      {/* OCR Text */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          Detected OCR text
        </Text>
        <Text
          selectable
          style={[styles.ocrText, { color: colors.mutedForeground }]}
        >
          {primary.ocr_text || 'No OCR text recorded.'}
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
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  notFoundText: {
    fontSize: 17,
    fontWeight: '600',
  },
  backPill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  mediaBox: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    height: 300,
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  videoBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  videoBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  warningText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  causeText: {
    fontSize: 14,
    lineHeight: 20,
  },
  bankText: {
    fontSize: 20,
    fontWeight: '700',
  },
  nameText: {
    fontSize: 16,
    fontWeight: '500',
  },
  amountText: {
    fontSize: 13,
    fontWeight: '600',
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    marginTop: 4,
  },
  accountNumber: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  copyBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  statusActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  mediaActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  mediaActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  mediaActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  helperMsg: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  sectionHint: {
    fontSize: 13,
    lineHeight: 18,
  },
  phoneRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  phoneInput: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  chatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  chatBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  noteInput: {
    minHeight: 84,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    textAlignVertical: 'top',
    fontSize: 14,
    lineHeight: 20,
  },
  ocrText: {
    fontSize: 13,
    lineHeight: 20,
  },
});
