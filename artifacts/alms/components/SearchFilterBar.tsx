import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';

interface SearchFilterBarProps {
  query: string;
  onChangeQuery: (q: string) => void;
  banks: string[];
  selectedBank: string | null;
  onSelectBank: (bank: string | null) => void;
}

export function SearchFilterBar({
  query,
  onChangeQuery,
  banks,
  selectedBank,
  onSelectBank,
}: SearchFilterBarProps) {
  const colors = useColors();

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Feather name="search" size={17} color={colors.mutedForeground} />
        <TextInput
          value={query}
          onChangeText={onChangeQuery}
          placeholder="Search bank, account name, or cause..."
          placeholderTextColor={colors.mutedForeground}
          style={[styles.input, { color: colors.foreground }]}
          returnKeyType="search"
          clearButtonMode="while-editing"
          testID="search-input"
        />
        {query.length > 0 ? (
          <Pressable onPress={() => onChangeQuery('')} hitSlop={8}>
            <Feather name="x" size={16} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>

      {banks.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <Pressable
            onPress={() => onSelectBank(null)}
            style={[
              styles.chip,
              {
                backgroundColor:
                  selectedBank === null ? colors.primary : colors.card,
                borderColor:
                  selectedBank === null ? colors.primary : colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color:
                    selectedBank === null
                      ? colors.primaryForeground
                      : colors.foreground,
                },
              ]}
            >
              All banks
            </Text>
          </Pressable>

          {banks.map((bank) => {
            const active = selectedBank === bank;
            return (
              <Pressable
                key={bank}
                onPress={() => onSelectBank(active ? null : bank)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: active
                        ? colors.primaryForeground
                        : colors.foreground,
                    },
                  ]}
                >
                  {bank}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
    marginBottom: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 46,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
