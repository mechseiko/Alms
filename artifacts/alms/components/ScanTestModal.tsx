import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';

interface ScanTestModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmitText: (text: string) => Promise<{ added: boolean; message: string }>;
}

const SAMPLE_FLYER =
  'URGENT APPEAL: Please kindly support baby Tunde for his hospital surgery. Target: ₦450,000.\nBank: GTBank\nAccount Number: 0123456789\nAccount Name: Adebayo Tunde Relief';

export function ScanTestModal({
  visible,
  onClose,
  onSubmitText,
}: ScanTestModalProps) {
  const colors = useColors();
  const [text, setText] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleParse = async () => {
    if (!text.trim() || submitting) return;
    setSubmitting(true);
    const res = await onSubmitText(text);
    setSubmitting(false);
    setFeedback(res.message);
    if (res.added) {
      setText('');
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 650);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.foreground }]}>
              Add from flyer text
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Feather name="x" size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>

          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Paste text from a text-only status or test Alms's on-device Nigerian bank detector.
          </Text>

          <TextInput
            value={text}
            onChangeText={(val) => {
              setText(val);
              if (feedback) setFeedback(null);
            }}
            multiline
            numberOfLines={5}
            placeholder="Paste donation text with a 10-digit account number and bank name..."
            placeholderTextColor={colors.mutedForeground}
            style={[
              styles.textarea,
              {
                backgroundColor: colors.muted,
                borderColor: colors.border,
                color: colors.foreground,
              },
            ]}
          />

          {feedback ? (
            <Text style={[styles.feedback, { color: colors.accentText }]}>
              {feedback}
            </Text>
          ) : null}

          <View style={styles.footerRow}>
            <Pressable
              onPress={() => setText(SAMPLE_FLYER)}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.muted },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.foreground }]}>
                Fill sample
              </Text>
            </Pressable>

            <Pressable
              onPress={handleParse}
              disabled={!text.trim() || submitting}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: !text.trim() || submitting ? 0.5 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.primaryBtnText,
                  { color: colors.primaryForeground },
                ]}
              >
                {submitting ? 'Detecting...' : 'Detect & Save'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 21, 21, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  textarea: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    minHeight: 120,
    textAlignVertical: 'top',
    fontSize: 14,
    lineHeight: 20,
  },
  feedback: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  primaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
