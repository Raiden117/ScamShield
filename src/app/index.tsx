import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IntelligencePanel } from '@/components/intelligence-panel';
import { extractTextFromImage } from '@/services/ocr';
import { runIntelligence } from '@/services/intelligence';
import type { IntelligenceResult } from '@/services/intelligence/types';
import {
  MaxContentWidth,
  Motion,
  Radius,
  ScreenPadding,
  Spacing,
} from '@/constants/theme';
import { useHistory } from '@/hooks/use-history';
import { useTheme } from '@/hooks/use-theme';

// ─── Types ───────────────────────────────────────────────────────────────────

type RiskLevel = 'safe' | 'warning' | 'danger';

type AnalysisInsight = {
  title: string;
  desc: string;
  type: RiskLevel;
};

type AnalysisResult = {
  score: number;
  level: string;
  color: RiskLevel;
  insights: AnalysisInsight[];
};

type AppState =
  | 'idle'
  | 'extracting-ocr'   // extracting text from image
  | 'analyzing'        // calling scam analysis API
  | 'done'
  | 'error';

// ─── Animated Button ─────────────────────────────────────────────────────────

function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const theme = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = () =>
    Animated.timing(scale, { toValue: 0.97, duration: Motion.micro, useNativeDriver: true }).start();
  const onPressOut = () =>
    Animated.timing(scale, { toValue: 1, duration: Motion.fast, useNativeDriver: true }).start();

  return (
    <Animated.View style={[{ transform: [{ scale }] }, styles.primaryButtonWrapper]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={disabled || loading}
        style={[
          styles.primaryButton,
          { backgroundColor: theme.accent },
          (disabled || loading) && styles.buttonDisabled,
        ]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {loading ? (
          <ActivityIndicator color={theme.background} size="small" />
        ) : (
          <ThemedText variant="bodySemibold" style={{ color: theme.background }}>
            {label}
          </ThemedText>
        )}
      </Pressable>
    </Animated.View>
  );
}

function SecondaryButton({
  label,
  onPress,
  loading,
}: {
  label: string;
  onPress?: () => void;
  loading?: boolean;
}) {
  const theme = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = () =>
    Animated.timing(scale, { toValue: 0.97, duration: Motion.micro, useNativeDriver: true }).start();
  const onPressOut = () =>
    Animated.timing(scale, { toValue: 1, duration: Motion.fast, useNativeDriver: true }).start();

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={loading}
        style={[
          styles.secondaryButton,
          { borderColor: theme.border, backgroundColor: theme.surface },
          loading && styles.buttonDisabled,
        ]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {loading ? (
          <ActivityIndicator color={theme.textSecondary} size="small" />
        ) : (
          <ThemedText variant="bodyMedium" color="textSecondary">
            {label}
          </ThemedText>
        )}
      </Pressable>
    </Animated.View>
  );
}

// ─── Score Ring ───────────────────────────────────────────────────────────────

function ScoreRing({ score, color }: { score: number; color: RiskLevel }) {
  const theme = useTheme();
  const fg = (theme as any)[color] as string;
  const iconBg = (theme as any)[`${color}Surface`] ?? theme.surface;

  return (
    <View style={styles.scoreRingWrapper}>
      <View style={[styles.scoreRingOuter, { borderColor: fg + '28' }]}>
        <View style={[styles.scoreRingInner, { backgroundColor: iconBg }]}>
          <ThemedText variant="display" style={{ color: fg, letterSpacing: -1 }}>
            {score}
          </ThemedText>
          <ThemedText variant="caption" style={{ color: fg, marginTop: -2 }}>
            / 100
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

// ─── Risk Badge ───────────────────────────────────────────────────────────────

function RiskBadge({ level, color }: { level: string; color: RiskLevel }) {
  const theme = useTheme();
  const bg = (theme as any)[`${color}Surface`] ?? theme.surface;
  const fg = (theme as any)[color] ?? theme.accent;

  return (
    <View style={[styles.riskBadge, { backgroundColor: bg }]}>
      <ThemedText variant="labelBold" style={{ color: fg }}>
        {level}
      </ThemedText>
    </View>
  );
}

// ─── Insight Row ──────────────────────────────────────────────────────────────

function InsightRow({ insight, isLast }: { insight: AnalysisInsight; isLast: boolean }) {
  const theme = useTheme();
  const fg = (theme as any)[insight.type] as string;

  return (
    <View
      style={[
        styles.insightRow,
        !isLast && { borderBottomWidth: 1, borderBottomColor: theme.border },
      ]}
    >
      <View style={[styles.insightDot, { backgroundColor: fg }]} />
      <View style={styles.insightContent}>
        <ThemedText variant="bodySemibold" style={{ color: fg }}>
          {insight.title}
        </ThemedText>
        <ThemedText variant="label" color="textSecondary" style={styles.insightDesc}>
          {insight.desc}
        </ThemedText>
      </View>
    </View>
  );
}

// ─── Image Preview ────────────────────────────────────────────────────────────

function ImagePreview({
  uri,
  onRemove,
}: {
  uri: string;
  onRemove: () => void;
}) {
  const theme = useTheme();

  return (
    <View style={[styles.imagePreviewWrapper, { borderColor: theme.border }]}>
      <Image
        source={{ uri }}
        style={styles.imagePreview}
        resizeMode="cover"
        accessibilityLabel="Selected image for OCR scan"
      />
      {/* Remove button */}
      <Pressable
        onPress={onRemove}
        style={[styles.imageRemoveBtn, { backgroundColor: theme.background }]}
        accessibilityLabel="Remove image"
        accessibilityRole="button"
      >
        <ThemedText variant="caption" color="textSecondary">
          ✕
        </ThemedText>
      </Pressable>
      {/* Label */}
      <View style={[styles.imageLabel, { backgroundColor: theme.surface + 'E0' }]}>
        <ThemedText variant="caption" color="textSecondary">
          Image selected — text will be extracted automatically
        </ThemedText>
      </View>
    </View>
  );
}

// ─── OCR Status Banner ────────────────────────────────────────────────────────

function StatusBanner({
  message,
  type = 'info',
}: {
  message: string;
  type?: 'info' | 'error';
}) {
  const theme = useTheme();
  const bg = type === 'error' ? theme.dangerSurface : theme.accentSurface;
  const fg = type === 'error' ? theme.danger : theme.accentText;

  return (
    <View
      style={[
        styles.statusBanner,
        { backgroundColor: bg, borderColor: fg + '40' },
      ]}
    >
      <ThemedText variant="label" style={{ color: fg }}>
        {message}
      </ThemedText>
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function AnalyzerScreen() {
  const theme = useTheme();
  const { addHistoryItem } = useHistory();

  const [text, setText] = useState('');
  const [appState, setAppState] = useState<AppState>('idle');
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inputFocused, setInputFocused] = useState(false);

  // OCR image state
  const [pickedImageUri, setPickedImageUri] = useState<string | null>(null);
  const [pickedImageBase64, setPickedImageBase64] = useState<string | null>(null);
  const [pickedMimeType, setPickedMimeType] = useState<string>('image/jpeg');
  const [extractedText, setExtractedText] = useState<string | null>(null);

  // Live intelligence state
  // undefined = loading, null = idle/not started, IntelligenceResult = done
  const [intelligence, setIntelligence] = useState<IntelligenceResult | null | undefined>(null);

  const isLoading = appState === 'extracting-ocr' || appState === 'analyzing';
  const canAnalyze = (text.trim().length > 0 || pickedImageUri !== null) && !isLoading;

  // ─ Image Picker ──────────────────────────────────────────────────────────

  const pickImage = async (fromCamera: boolean) => {
    setError(null);

    const { status } = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== 'granted') {
      setError(fromCamera
        ? 'Camera permission denied. Enable it in Settings.'
        : 'Photo library permission denied. Enable it in Settings.');
      return;
    }

    const pickerResult = fromCamera
      ? await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
        base64: true,
      })
      : await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
        base64: true,
      });

    if (pickerResult.canceled) return;

    const asset = pickerResult.assets[0];
    const mimeType = asset.mimeType ?? 'image/jpeg';

    setPickedImageUri(asset.uri);
    setPickedImageBase64(asset.base64 ?? null);
    setPickedMimeType(mimeType);
    setExtractedText(null);
    setResult(null);
    setError(null);
    // Clear manual text when an image is picked
    setText('');
  };

  const removeImage = () => {
    setPickedImageUri(null);
    setPickedImageBase64(null);
    setExtractedText(null);
    setResult(null);
    setError(null);
  };

  // ─ Main Analyze Flow ─────────────────────────────────────────────────────

  const analyze = async () => {
    if (!canAnalyze) return;

    setResult(null);
    setError(null);

    let analysisText = text.trim();

    // Step 1: OCR if image is attached and we haven't extracted yet
    if (pickedImageBase64 && !extractedText) {
      setAppState('extracting-ocr');

      const ocrResult = await extractTextFromImage(pickedImageBase64, pickedMimeType);

      if (!ocrResult.success) {
        setError(ocrResult.error);
        setAppState('error');
        return;
      }

      setExtractedText(ocrResult.text);
      analysisText = ocrResult.text;
    } else if (extractedText) {
      analysisText = extractedText;
    }

    if (!analysisText) {
      setError('No text found to analyze.');
      setAppState('error');
      return;
    }

    // Step 2: Scam analysis
    setAppState('analyzing');

    const apiKey = process.env.EXPO_PUBLIC_OPENROUTER_API_KEY;
    if (!apiKey || apiKey === 'your_openrouter_api_key_here') {
      setError('API key not configured. Add EXPO_PUBLIC_OPENROUTER_API_KEY to your .env file.');
      setAppState('error');
      return;
    }

    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://scamshield.ai',
          'X-Title': 'ScamShield AI',
        },
        body: JSON.stringify({
          model: 'meta-llama/llama-3.1-8b-instruct',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: `You are a cybersecurity expert analyzing messages for scams, phishing, and fraud.

Analyze the submitted text and return a JSON object with this exact structure:
{
  "score": <number 0-99 representing risk severity>,
  "level": <"Safe", "Moderate Risk", or "High Risk">,
  "color": <"safe", "warning", or "danger">,
  "insights": [
    {
      "title": <brief finding title>,
      "desc": <explanation>,
      "type": <"safe", "warning", or "danger">
    }
  ]
}

SCORING RULES — follow these strictly:

Safe (score 0-25, color "safe"):
- Well-known globally recognised legitimate domains submitted alone with no suspicious context: google.com, instagram.com, facebook.com, youtube.com, twitter.com, x.com, amazon.com, apple.com, microsoft.com, linkedin.com, whatsapp.com, netflix.com, spotify.com, github.com, etc.
- Normal conversational messages with no suspicious elements
- OTPs or verification codes without pressure or requests for personal info

Moderate Risk (score 26-60, color "warning"):
- Messages with some urgency but no clear fraud attempt
- Unknown or unfamiliar domains or shortened URLs (bit.ly, tinyurl) with no other red flags
- Slightly unusual requests that could still be legitimate

High Risk (score 61-99, color "danger"):
- Messages demanding immediate action AND requesting personal info, credentials, or payment
- Impersonation of banks, government bodies, or known brands with suspicious links
- Typosquatted domains (instagramm.com, g00gle.com, amaz0n.com, paypa1.com)
- Malformed URLs (missing //, random subdomains on well-known brands)
- Prize, lottery, inheritance scams or fake job offers asking for upfront payment
- Threats of account suspension or legal action to force action

CRITICAL RULES:
- A legitimate well-known domain like instagram.com or google.com submitted ALONE = score 5-15, "Safe"
- Only raise the score if the MESSAGE CONTEXT is suspicious, not just because a URL is present
- http:// instead of https:// on a well-known brand = genuine red flag (note it but do not max the score alone)
- Return ONLY valid JSON. No markdown formatting, no text outside the JSON object.`,
            },
            {
              role: 'user',
              content: analysisText,
            },
          ],
        }),
      });

      const data = await response.json();
      console.log('[ScamShield] API response:', JSON.stringify(data, null, 2));

      if (!response.ok || data.error) {
        const msg = data.error?.message ?? `API error ${response.status}`;
        setError(`API error: ${msg}`);
        setAppState('error');
        return;
      }

      if (data.choices?.[0]?.message?.content) {
        let parsed: AnalysisResult;
        try {
          parsed = JSON.parse(data.choices[0].message.content);
        } catch {
          console.error('[ScamShield] JSON parse failed:', data.choices[0].message.content);
          setError('The model returned an unexpected format. Please try again.');
          setAppState('error');
          return;
        }

        setResult(parsed);
        setAppState('done');

        await addHistoryItem({
          text: analysisText,
          score: parsed.score,
          level: parsed.level,
          color: parsed.color,
          insights: parsed.insights,
        });

        // ── Fire intelligence lookup (non-blocking) ──────────────────────
        // Start with loading state (undefined), run concurrently.
        setIntelligence(undefined);
        runIntelligence(analysisText)
          .then((intel) => setIntelligence(intel))
          .catch(() =>
            setIntelligence({
              providers: [],
              evidence: [],
              completedAt: new Date().toISOString(),
            }),
          );
      } else {
        console.error('[ScamShield] No content in response:', data);
        setError('No response from model. Check your API key or try again.');
        setAppState('error');
      }
    } catch (err) {
      console.error(err);
      setError('Something went wrong. Check your connection and try again.');
      setAppState('error');
    }
  };

  const handleClear = () => {
    setText('');
    setResult(null);
    setError(null);
    setAppState('idle');
    setPickedImageUri(null);
    setPickedImageBase64(null);
    setExtractedText(null);
    setIntelligence(null);
  };

  // ─ Loading label ─────────────────────────────────────────────────────────

  const analyzeLabel = (() => {
    if (appState === 'extracting-ocr') return 'Reading image…';
    if (appState === 'analyzing') return 'Analyzing…';
    return 'Analyze';
  })();

  // ─ Render ─────────────────────────────────────────────────────────────────

  return (
    <ThemedView style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >

          {/* ─ Header ─────────────────────────────────────────── */}
          <View style={styles.header}>
            <ThemedText variant="title" color="text">
              Analyzer
            </ThemedText>
            <ThemedText variant="body" color="textSecondary" style={styles.headerSub}>
              Paste a message, link, or scan an image to check for scam signals.
            </ThemedText>
          </View>

          {/* ─ Image Preview (if image picked) ────────────────── */}
          {pickedImageUri && (
            <ImagePreview uri={pickedImageUri} onRemove={removeImage} />
          )}

          {/* ─ Extracted text display (after OCR) ─────────────── */}
          {extractedText && !result && (
            <StatusBanner
              message={`Text extracted from image — ready to analyze.`}
              type="info"
            />
          )}

          {/* ─ Text Input (hidden if image attached) ──────────── */}
          {!pickedImageUri && (
            <View
              style={[
                styles.inputCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: inputFocused ? theme.accent : theme.border,
                },
              ]}
            >
              <TextInput
                style={[styles.textInput, { color: theme.text }]}
                placeholder="Paste message, link, or number…"
                placeholderTextColor={theme.textTertiary}
                multiline
                value={text}
                onChangeText={setText}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                textAlignVertical="top"
                accessibilityLabel="Message input"
              />

              <View style={styles.inputFooter}>
                <ThemedText variant="caption" color="textTertiary">
                  {text.length > 0 ? `${text.length} characters` : 'Supports SMS, WhatsApp, URLs'}
                </ThemedText>
                {text.length > 0 && (
                  <Pressable
                    onPress={handleClear}
                    style={styles.clearBtn}
                    accessibilityLabel="Clear input"
                  >
                    <ThemedText variant="label" color="textSecondary">
                      Clear
                    </ThemedText>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {/* ─ Action Row ─────────────────────────────────────── */}
          <View style={styles.actionRow}>
            {/* Image scan options */}
            {!pickedImageUri ? (
              <SecondaryButton
                label="Scan Image"
                onPress={() => pickImage(false)}
              />
            ) : (
              <SecondaryButton
                label="Change Image"
                onPress={() => pickImage(false)}
              />
            )}

            <PrimaryButton
              label={analyzeLabel}
              onPress={analyze}
              disabled={!canAnalyze}
              loading={isLoading}
            />
          </View>

          {/* ─ Error ──────────────────────────────────────────── */}
          {error && <StatusBanner message={error} type="error" />}

          {/* ─ Result ─────────────────────────────────────────── */}
          {result && (
            <View style={styles.resultSection}>

              {/* Verdict card */}
              <View style={[styles.verdictCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <ScoreRing score={result.score} color={result.color} />
                <View style={styles.verdictMeta}>
                  <RiskBadge level={result.level} color={result.color} />
                  <ThemedText variant="body" color="textSecondary" style={styles.verdictDesc}>
                    {result.color === 'safe'
                      ? 'No significant risk signals detected.'
                      : result.color === 'warning'
                        ? 'Some suspicious elements found. Exercise caution.'
                        : 'Strong scam indicators detected. Do not interact.'}
                  </ThemedText>
                </View>
              </View>

              {/* Insights */}
              {result.insights.length > 0 && (
                <View style={styles.insightsSection}>
                  <ThemedText variant="label" color="textTertiary" style={styles.insightsSectionLabel}>
                    FINDINGS
                  </ThemedText>
                  <View style={[styles.insightsList, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    {result.insights.map((insight, i) => (
                      <InsightRow
                        key={i}
                        insight={insight}
                        isLast={i === result.insights.length - 1}
                      />
                    ))}
                  </View>
                </View>
              )}

              {/* Analyzed text (from OCR) */}
              {extractedText && (
                <View style={styles.insightsSection}>
                  <ThemedText variant="label" color="textTertiary" style={styles.insightsSectionLabel}>
                    EXTRACTED TEXT
                  </ThemedText>
                  <View style={[styles.extractedTextCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <ThemedText variant="label" color="textSecondary" style={{ lineHeight: 20 }}>
                      {extractedText}
                    </ThemedText>
                  </View>
                </View>
              )}

              {/* Live Intelligence Panel */}
              {intelligence !== null && (
                <IntelligencePanel result={intelligence} />
              )}

            </View>
          )}

        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: { flex: 1 },
  scroll: {
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: ScreenPadding,
    paddingTop: Spacing.sp24,
    paddingBottom: Spacing.sp64 + Spacing.sp40,
    gap: Spacing.sp16,
  },

  // Header
  header: { gap: Spacing.sp6, marginBottom: Spacing.sp8 },
  headerSub: { lineHeight: 22 },

  // Image preview
  imagePreviewWrapper: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  imagePreview: {
    width: '100%',
    height: 200,
  },
  imageRemoveBtn: {
    position: 'absolute',
    top: Spacing.sp8,
    right: Spacing.sp8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageLabel: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: Spacing.sp10,
  },

  // Input
  inputCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  textInput: {
    minHeight: 140,
    maxHeight: 280,
    paddingTop: Spacing.sp16,
    paddingBottom: Spacing.sp12,
    paddingHorizontal: Spacing.sp16,
    fontSize: 15,
    lineHeight: 22,
  },
  inputFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.sp16,
    paddingBottom: Spacing.sp12,
    paddingTop: Spacing.sp4,
  },
  clearBtn: {
    paddingVertical: Spacing.sp4,
    paddingHorizontal: Spacing.sp8,
  },

  // Status banner
  statusBanner: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sp14,
  },

  // Actions
  actionRow: { flexDirection: 'row', gap: Spacing.sp8 },
  primaryButtonWrapper: { flex: 2 },
  primaryButton: {
    height: 48,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sp24,
  },
  secondaryButton: {
    flex: 1,
    height: 48,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sp16,
  },
  buttonDisabled: { opacity: 0.45 },

  // Result
  resultSection: { gap: Spacing.sp16, marginTop: Spacing.sp8 },
  verdictCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp20,
    padding: Spacing.sp20,
  },
  scoreRingWrapper: { alignItems: 'center', justifyContent: 'center' },
  scoreRingOuter: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreRingInner: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verdictMeta: { flex: 1, gap: Spacing.sp8 },
  riskBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.sp10,
    paddingVertical: Spacing.sp4,
    borderRadius: Radius.sm,
  },
  verdictDesc: { lineHeight: 21 },

  // Insights
  insightsSection: { gap: Spacing.sp8 },
  insightsSectionLabel: { letterSpacing: 0.8, marginLeft: Spacing.sp4 },
  insightsList: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  insightRow: {
    flexDirection: 'row',
    gap: Spacing.sp14,
    paddingVertical: Spacing.sp14,
    paddingHorizontal: Spacing.sp16,
  },
  insightDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 4,
    flexShrink: 0,
  },
  insightContent: { flex: 1, gap: Spacing.sp4 },
  insightDesc: { lineHeight: 18 },

  // Extracted text
  extractedTextCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.sp16,
  },
});
