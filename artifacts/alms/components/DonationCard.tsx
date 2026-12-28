import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import type { DonationGroup } from '@/types/alms';

interface DonationCardProps {
  group: DonationGroup;
  isCopied: boolean;
  onPress: () => void;
  onCopy: () => void;
  onToggleSave: () => void;
  onMarkDonated: () => void;
  onMarkLater: () => void;
}

function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function DonationCard({
  group,
  isCopied,
  onPress,
  onCopy,
  onToggleSave,
  onMarkDonated,
  onMarkLater,
}: DonationCardProps) {
  const colors = useColors();
  const { primary } = group;
  const previewUri = primary.thumbnail_path || primary.file_path || null;
  const isDonated = group.status === 'donated';
  const isLater = group.status === 'later';

  return (
    <Pressable
      onPress={onPress}
      testID={`donation-card-${group.account_number}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: group.hasManyPostsWarning ? colors.accent : colors.border,
          opacity: pressed ? 0.96 : 1,
        },
      ]}
    >
      {/* Top badges row */}
      <View style={styles.metaRow}>
        <View style={styles.metaLeft}>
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
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.secondary },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  { color: colors.secondaryForeground },
                ]}
              >
                Seen {group.seenCount} times
              </Text>
            </View>
          ) : null}

          {isLater ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.accentSoft },
              ]}
            >
              <Text style={[styles.badgeText, { color: colors.accentText }]}>
                Later
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={[styles.timeText, { color: colors.mutedForeground }]}>
          {formatRelativeTime(group.latestSeenAt)}
        </Text>
      </View>

      {/* 5+ posts scam / duplicate warning */}
      {group.hasManyPostsWarning ? (
        <View
          style={[
            styles.warningBanner,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.accent,
            },
          ]}
        >
          <Feather name="alert-triangle" size={14} color={colors.accentText} />
          <Text style={[styles.warningText, { color: colors.accentText }]}>
            Many posts, verify before sending
          </Text>
        </View>
      ) : null}

      {/* Main content row: thumbnail + cause + bank/account */}
      <View style={styles.bodyRow}>
        <View
          style={[
            styles.thumbnailWrap,
            { backgroundColor: colors.muted, borderColor: colors.border },
          ]}
        >
          {previewUri ? (
            <Image
              source={{ uri: previewUri }}
              style={styles.thumbnail}
              contentFit="cover"
            />
          ) : (
            <Feather
              name={primary.type === 'video' ? 'video' : 'file-text'}
              size={22}
              color={colors.mutedForeground}
            />
          )}
          {primary.type === 'video' ? (
            <View style={[styles.videoTag, { backgroundColor: colors.brandTeal }]}>
              <Feather name="play" size={10} color="#FFFFFF" />
            </View>
          ) : null}
        </View>

        <View style={styles.infoCol}>
          <Text
            style={[styles.causeText, { color: colors.mutedForeground }]}
            numberOfLines={2}
          >
            {primary.cause}
          </Text>

          <Text
            style={[styles.bankAndName, { color: colors.foreground }]}
            numberOfLines={1}
          >
            {primary.bank}
          </Text>
          <Text
            style={[styles.accountName, { color: colors.foreground }]}
            numberOfLines={1}
          >
            {primary.account_name}
          </Text>
        </View>
      </View>

      {/* Large monospace account number box */}
      <View
        style={[
          styles.accountBox,
          { backgroundColor: colors.muted, borderColor: colors.border },
        ]}
      >
        <View style={styles.accountNumberWrap}>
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
          {primary.amount_needed ? (
            <Text style={[styles.amountText, { color: colors.accentText }]}>
              Target: {primary.amount_needed}
            </Text>
          ) : null}
        </View>

        <Pressable
          onPress={onCopy}
          testID={`copy-btn-${group.account_number}`}
          style={({ pressed }) => [
            styles.copyButton,
            {
              backgroundColor: isCopied ? colors.accent : colors.primary,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <Feather
            name={isCopied ? 'check' : 'copy'}
            size={16}
            color={isCopied ? colors.accentForeground : colors.primaryForeground}
          />
          <Text
            style={[
              styles.copyButtonText,
              {
                color: isCopied
                  ? colors.accentForeground
                  : colors.primaryForeground,
              },
            ]}
          >
            {isCopied ? 'Copied' : 'Copy'}
          </Text>
        </Pressable>
      </View>

      {/* Secondary action row: Save, Mark as donated, Later */}
      <View style={styles.actionsRow}>
        <Pressable
          onPress={onToggleSave}
          testID={`save-btn-${group.account_number}`}
          style={({ pressed }) => [
            styles.actionChip,
            {
              backgroundColor: group.saved ? colors.accentSoft : colors.muted,
              borderColor: group.saved ? colors.accent : 'transparent',
              opacity: pressed ? 0.8 : 1,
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
              {
                color: group.saved ? colors.accentText : colors.foreground,
              },
            ]}
          >
            {group.saved ? 'Saved' : 'Save'}
          </Text>
        </Pressable>

        <Pressable
          onPress={onMarkDonated}
          testID={`donate-btn-${group.account_number}`}
          style={({ pressed }) => [
            styles.actionChip,
            {
              backgroundColor: isDonated ? colors.secondary : colors.muted,
              borderColor: isDonated ? colors.primary : 'transparent',
              opacity: pressed ? 0.8 : 1,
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
            {isDonated ? 'Donated' : 'Mark donated'}
          </Text>
        </Pressable>

        {!isDonated ? (
          <Pressable
            onPress={onMarkLater}
            testID={`later-btn-${group.account_number}`}
            style={({ pressed }) => [
              styles.actionChip,
              {
                backgroundColor: isLater ? colors.accentSoft : colors.muted,
                opacity: pressed ? 0.8 : 1,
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  timeText: {
    fontSize: 12,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  warningText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  bodyRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  thumbnailWrap: {
    width: 64,
    height: 64,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  videoTag: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
    gap: 2,
  },
  causeText: {
    fontSize: 13,
    lineHeight: 18,
  },
  bankAndName: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 2,
  },
  accountName: {
    fontSize: 15,
    fontWeight: '500',
  },
  accountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  accountNumberWrap: {
    flex: 1,
    gap: 2,
  },
  accountNumber: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  amountText: {
    fontSize: 12,
    fontWeight: '600',
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  copyButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
