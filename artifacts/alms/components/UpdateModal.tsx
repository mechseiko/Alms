import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';

export type UpdateModalState =
  | { kind: 'checking' }
  | {
      kind: 'available';
      currentVersion: string;
      latestVersion: string;
      releaseName: string;
      notes: string;
      downloadUrl: string;
      /** True when the app was installed from Google Play; update via Play. */
      storeMode?: boolean;
    }
  | { kind: 'latest'; currentVersion: string }
  | { kind: 'error'; message: string };

interface UpdateModalProps {
  visible: boolean;
  state: UpdateModalState;
  onClose: () => void;
}

export function UpdateModal({ visible, state, onClose }: UpdateModalProps) {
  const colors = useColors();
  const [rendered, setRendered] = useState<boolean>(visible);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setRendered(true);
      progress.setValue(0);
      Animated.spring(progress, {
        toValue: 1,
        damping: 20,
        stiffness: 220,
        mass: 0.8,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: 160,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }
  }, [visible, progress]);

  const handleUpdate = async () => {
    if (state.kind !== 'available') return;
    try {
      await Linking.openURL(state.downloadUrl);
    } catch {
      // Browser handoff failed; the URL is also on the GitHub release page.
    }
    onClose();
  };

  const cardStyle = {
    opacity: progress,
    transform: [
      {
        translateY: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [18, 0],
        }),
      },
      {
        scale: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.94, 1],
        }),
      },
    ],
  };

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.backdrop,
            {
              opacity: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 1],
              }),
            },
          ]}
        />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <Animated.View
          style={[
            styles.card,
            cardStyle,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {state.kind === 'checking' ? (
            <>
              <View style={[styles.iconCircle, { backgroundColor: colors.secondary }]}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
              <Text style={[styles.title, { color: colors.foreground }]}>
                Checking for updates
              </Text>
              <Text style={[styles.body, { color: colors.mutedForeground }]}>
                Looking at the newest build on GitHub Releases…
              </Text>
            </>
          ) : null}

          {state.kind === 'available' ? (
            <>
              <View style={[styles.iconCircle, { backgroundColor: colors.accentSoft }]}>
                <Feather
                  name={state.storeMode ? 'shopping-bag' : 'download-cloud'}
                  size={26}
                  color={colors.accentText}
                />
              </View>
              <Text style={[styles.title, { color: colors.foreground }]}>
                Update available
              </Text>
              <Text style={[styles.body, { color: colors.mutedForeground }]}>
                v{state.latestVersion} is ready. You are on v{state.currentVersion}.
              </Text>

              {state.notes ? (
                <View style={[styles.notes, { backgroundColor: colors.muted }]}>
                  <Text
                    style={[styles.notesText, { color: colors.secondaryForeground }]}
                    numberOfLines={5}
                  >
                    {state.notes}
                  </Text>
                </View>
              ) : null}

              <Pressable
                onPress={() => void handleUpdate()}
                testID="update-now-btn"
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                <Feather
                  name={state.storeMode ? 'external-link' : 'download'}
                  size={17}
                  color={colors.primaryForeground}
                />
                <Text
                  style={[styles.primaryBtnText, { color: colors.primaryForeground }]}
                >
                  {state.storeMode ? 'Open Google Play' : 'Update now'}
                </Text>
              </Pressable>
              <Text style={[styles.caption, { color: colors.mutedForeground }]}>
                {state.storeMode
                  ? 'Opens Google Play to install the update.'
                  : 'Opens the APK download. When it finishes, open the file and tap Install.'}
              </Text>
              <Pressable onPress={onClose} style={styles.ghostBtn}>
                <Text style={[styles.ghostBtnText, { color: colors.mutedForeground }]}>
                  Later
                </Text>
              </Pressable>
            </>
          ) : null}

          {state.kind === 'latest' ? (
            <>
              <View style={[styles.iconCircle, { backgroundColor: colors.secondary }]}>
                <Feather name="check-circle" size={26} color={colors.primary} />
              </View>
              <Text style={[styles.title, { color: colors.foreground }]}>
                You are up to date
              </Text>
              <Text style={[styles.body, { color: colors.mutedForeground }]}>
                v{state.currentVersion} is the newest build available.
              </Text>
              <Pressable
                onPress={onClose}
                testID="update-done-btn"
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 },
                ]}
              >
                <Text
                  style={[styles.primaryBtnText, { color: colors.primaryForeground }]}
                >
                  Done
                </Text>
              </Pressable>
            </>
          ) : null}

          {state.kind === 'error' ? (
            <>
              <View style={[styles.iconCircle, { backgroundColor: colors.secondary }]}>
                <Feather name="alert-circle" size={26} color={colors.destructive} />
              </View>
              <Text style={[styles.title, { color: colors.foreground }]}>
                Could not check for updates
              </Text>
              <Text style={[styles.body, { color: colors.mutedForeground }]}>
                {state.message}
              </Text>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 },
                ]}
              >
                <Text
                  style={[styles.primaryBtnText, { color: colors.primaryForeground }]}
                >
                  Close
                </Text>
              </Pressable>
            </>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  backdrop: {
    backgroundColor: 'rgba(8, 16, 16, 0.62)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    gap: 10,
    alignItems: 'center',
  },
  iconCircle: {
    width: 58,
    height: 58,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  notes: {
    alignSelf: 'stretch',
    borderRadius: 12,
    padding: 12,
    marginTop: 2,
  },
  notesText: {
    fontSize: 13,
    lineHeight: 19,
  },
  primaryBtn: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 13,
    marginTop: 6,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 2,
  },
  ghostBtn: {
    paddingVertical: 8,
  },
  ghostBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
