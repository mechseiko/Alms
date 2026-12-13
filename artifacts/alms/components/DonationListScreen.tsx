import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { DonationCard } from '@/components/DonationCard';
import { ScanTestModal } from '@/components/ScanTestModal';
import { SearchFilterBar } from '@/components/SearchFilterBar';
import { UpdateModal } from '@/components/UpdateModal';
import { useAlms } from '@/context/AlmsContext';
import { useAppUpdate } from '@/hooks/useAppUpdate';
import { useColors } from '@/hooks/useColors';
import type { DonationGroup } from '@/types/alms';

interface DonationListScreenProps {
  mode: 'today' | 'saved' | 'done';
  title: string;
  emptyIcon: React.ComponentProps<typeof Feather>['name'];
  emptyTitle: string;
  emptySubtitle: string;
}

export function DonationListScreen({
  mode,
  title,
  emptyIcon,
  emptyTitle,
  emptySubtitle,
}: DonationListScreenProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    groups,
    isScanning,
    scanMessage,
    scanProgress,
    copiedAccount,
    scanNow,
    copyAccountNumber,
    toggleSaveGroup,
    markStatusGroup,
    addDonationFromText,
  } = useAlms();

  // Today is the landing tab, so the update check runs here by itself.
  const update = useAppUpdate(mode === 'today');

  const [query, setQuery] = useState<string>('');
  const [selectedBank, setSelectedBank] = useState<string | null>(null);
  const [pasteModalVisible, setPasteModalVisible] = useState<boolean>(false);

  const tabGroups = useMemo<DonationGroup[]>(() => {
    if (mode === 'today') {
      return groups.filter((g) => g.status !== 'donated');
    }
    if (mode === 'saved') {
      return groups.filter((g) => g.saved);
    }
    return groups.filter((g) => g.status === 'donated');
  }, [groups, mode]);

  const availableBanks = useMemo<string[]>(() => {
    const set = new Set<string>();
    for (const g of tabGroups) {
      if (g.primary.bank) set.add(g.primary.bank);
    }
    return Array.from(set).sort();
  }, [tabGroups]);

  const filteredGroups = useMemo<DonationGroup[]>(() => {
    const q = query.trim().toLowerCase();
    return tabGroups.filter((g) => {
      if (selectedBank && g.primary.bank !== selectedBank) {
        return false;
      }
      if (!q) return true;
      return (
        g.primary.bank.toLowerCase().includes(q) ||
        g.primary.account_name.toLowerCase().includes(q) ||
        g.primary.cause.toLowerCase().includes(q) ||
        g.account_number.includes(q)
      );
    });
  }, [tabGroups, query, selectedBank]);

  const topPadding = Platform.OS === 'web' ? 67 : insets.top + 12;
  const bottomPadding = Platform.OS === 'web' ? 104 : insets.bottom + 92;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Custom minimal header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: topPadding,
            borderBottomColor: colors.border,
            backgroundColor: colors.background,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>
            {title}
          </Text>
          {tabGroups.length > 0 ? (
            <View
              style={[
                styles.countPill,
                { backgroundColor: colors.secondary },
              ]}
            >
              <Text
                style={[
                  styles.countPillText,
                  { color: colors.secondaryForeground },
                ]}
              >
                {tabGroups.length}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setPasteModalVisible(true)}
            hitSlop={8}
            testID="paste-text-btn"
            style={({ pressed }) => [
              styles.iconBtn,
              { backgroundColor: colors.muted, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Feather name="plus" size={19} color={colors.foreground} />
          </Pressable>

          <Pressable
            onPress={() => void scanNow()}
            disabled={isScanning}
            hitSlop={8}
            testID="rescan-header-btn"
            style={({ pressed }) => [
              styles.iconBtn,
              { backgroundColor: colors.muted, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            {isScanning ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Feather name="refresh-cw" size={18} color={colors.foreground} />
            )}
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings')}
            hitSlop={8}
            testID="settings-header-btn"
            style={({ pressed }) => [
              styles.iconBtn,
              { backgroundColor: colors.muted, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Feather name="settings" size={18} color={colors.foreground} />
          </Pressable>
        </View>
      </View>

      <FlatList
        data={filteredGroups}
        keyExtractor={(item) => item.account_number}
        scrollEnabled={filteredGroups.length > 0 || isScanning}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: bottomPadding },
          filteredGroups.length === 0 ? styles.listEmptyContainer : null,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isScanning}
            onRefresh={() => void scanNow()}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListHeaderComponent={
          <View>
            {scanMessage || (isScanning && scanProgress) ? (
              <View
                style={[
                  styles.statusBanner,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Feather
                  name={isScanning ? 'loader' : 'info'}
                  size={14}
                  color={colors.secondaryForeground}
                />
                <Text
                  style={[
                    styles.statusBannerText,
                    { color: colors.secondaryForeground },
                  ]}
                >
                  {isScanning && scanProgress
                    ? `Scanning status ${scanProgress.done} of ${scanProgress.total}…`
                    : scanMessage}
                </Text>
              </View>
            ) : null}

            {tabGroups.length > 0 || query.length > 0 ? (
              <SearchFilterBar
                query={query}
                onChangeQuery={setQuery}
                banks={availableBanks}
                selectedBank={selectedBank}
                onSelectBank={setSelectedBank}
              />
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <DonationCard
            group={item}
            isCopied={copiedAccount === item.account_number}
            onPress={() =>
              router.push({
                pathname: '/donation/[id]',
                params: { id: item.primary.id },
              })
            }
            onCopy={() => void copyAccountNumber(item.account_number)}
            onToggleSave={() => void toggleSaveGroup(item.account_number)}
            onMarkDonated={() =>
              void markStatusGroup(
                item.account_number,
                item.status === 'donated' ? 'new' : 'donated'
              )
            }
            onMarkLater={() =>
              void markStatusGroup(
                item.account_number,
                item.status === 'later' ? 'new' : 'later'
              )
            }
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <View
              style={[
                styles.emptyIconCircle,
                { backgroundColor: colors.secondary },
              ]}
            >
              <Feather name={emptyIcon} size={28} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {query || selectedBank ? 'No matching donations' : emptyTitle}
            </Text>
            <Text
              style={[styles.emptySubtitle, { color: colors.mutedForeground }]}
            >
              {query || selectedBank
                ? 'Try clearing your search or bank filter.'
                : emptySubtitle}
            </Text>

            {mode === 'today' && !query && !selectedBank ? (
              <View style={styles.emptyActions}>
                <Pressable
                  onPress={() => void scanNow()}
                  disabled={isScanning}
                  style={({ pressed }) => [
                    styles.emptyPrimaryBtn,
                    {
                      backgroundColor: colors.primary,
                      opacity: pressed || isScanning ? 0.85 : 1,
                    },
                  ]}
                >
                  <Feather
                    name="refresh-cw"
                    size={16}
                    color={colors.primaryForeground}
                  />
                  <Text
                    style={[
                      styles.emptyPrimaryBtnText,
                      { color: colors.primaryForeground },
                    ]}
                  >
                    {isScanning ? 'Scanning...' : 'Scan Statuses'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setPasteModalVisible(true)}
                  style={({ pressed }) => [
                    styles.emptySecondaryBtn,
                    {
                      borderColor: colors.border,
                      backgroundColor: colors.card,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Feather name="file-text" size={15} color={colors.foreground} />
                  <Text
                    style={[
                      styles.emptySecondaryBtnText,
                      { color: colors.foreground },
                    ]}
                  >
                    Paste flyer text
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        }
      />

      <ScanTestModal
        visible={pasteModalVisible}
        onClose={() => setPasteModalVisible(false)}
        onSubmitText={addDonationFromText}
      />

      <UpdateModal
        visible={update.visible}
        state={update.state}
        onClose={update.dismiss}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  countPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  countPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  listEmptyContainer: {
    flexGrow: 1,
  },
  separator: {
    height: 12,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  statusBannerText: {
    fontSize: 12,
    flex: 1,
    lineHeight: 17,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 48,
    gap: 10,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  emptyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  emptyPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
  emptyPrimaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  emptySecondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
