import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Camera,
  Image as ImageIcon,
  Trash2,
  FileText,
  Sparkles,
  Search,
  ExternalLink,
  ChevronRight,
  Info,
  RotateCcw,
} from '@/components/icons';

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

// ─── Sample Test Presets ─────────────────────────────────────────────────────

const PRESET_SAMPLES = [
  {
    label: 'Bank SMS Phish',
    text: 'URGENT: Your Wells Fargo account has been locked due to suspicious activity. Verify identity immediately to restore access: https://wellsfargo-verify-alert.net/auth',
  },
  {
    label: 'Package Tracking',
    text: 'USPS: Your parcel could not be delivered due to missing postal fees ($1.95). Update your delivery address here: http://usps-redelivery-notice.com/track',
  },
  {
    label: 'Legitimate Domain',
    text: 'https://google.com',
  },
  {
    label: 'Crypto Giveaway',
    text: 'CONGRATULATIONS! You won 1.5 ETH in the Binance community giveaway. Send 0.05 ETH gas fee to claim: 0x71C...a49B',
  },
];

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
    Animated.timing(scale, { toValue: 0.98, duration: Motion.micro, useNativeDriver: Platform.OS !== 'web' }).start();
  const onPressOut = () =>
    Animated.timing(scale, { toValue: 1, duration: Motion.fast, useNativeDriver: Platform.OS !== 'web' }).start();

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
          <View style={styles.buttonInner}>
            <ActivityIndicator color="#070A12" size="small" />
            <ThemedText variant="bodySemibold" style={styles.primaryButtonText}>
              {label}
            </ThemedText>
          </View>
        ) : (
          <View style={styles.buttonInner}>
            <ShieldCheck size={18} color="#070A12" strokeWidth={2.4} />
            <ThemedText variant="bodySemibold" style={styles.primaryButtonText}>
              {label}
            </ThemedText>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

// ─── Score Gauge ─────────────────────────────────────────────────────────────

function ThreatGauge({ score, color }: { score: number; color: RiskLevel }) {
  const theme = useTheme();
  const fg = (theme as any)[color] as string;
  const bg = (theme as any)[`${color}Surface`] ?? theme.surfaceSecondary;

  return (
    <View style={styles.gaugeWrapper}>
      <View style={[styles.gaugeOuterRing, { borderColor: fg + '33' }]}>
        <View style={[styles.gaugeCore, { backgroundColor: bg, borderColor: fg + '66' }]}>
          <ThemedText variant="display" style={{ color: fg, letterSpacing: -1.5, fontWeight: '700' }}>
            {score}
          </ThemedText>
          <ThemedText variant="caption" style={{ color: fg, fontWeight: '600', fontSize: 10, marginTop: -4 }}>
            INDEX / 100
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

// ─── Risk Badge ───────────────────────────────────────────────────────────────

function RiskBadge({ level, color }: { level: string; color: RiskLevel }) {
  const theme = useTheme();
  const bg = (theme as any)[`${color}Surface`] ?? theme.surfaceSecondary;
  const fg = (theme as any)[color] ?? theme.accent;

  const IconComponent =
    color === 'danger'
      ? ShieldAlert
      : color === 'warning'
        ? AlertTriangle
        : ShieldCheck;

  return (
    <View style={[styles.riskBadge, { backgroundColor: bg, borderColor: fg + '40' }]}>
      <IconComponent size={14} color={fg} strokeWidth={2.2} />
      <ThemedText variant="labelBold" style={{ color: fg, letterSpacing: 0.2 }}>
        {level.toUpperCase()}
      </ThemedText>
    </View>
  );
}

// ─── Insight Row ──────────────────────────────────────────────────────────────

function InsightRow({ insight, isLast }: { insight: AnalysisInsight; isLast: boolean }) {
  const theme = useTheme();
  const fg = (theme as any)[insight.type] as string;
  const bg = (theme as any)[`${insight.type}Surface`] ?? theme.surfaceSecondary;

  const IconComponent =
    insight.type === 'danger'
      ? AlertCircle
      : insight.type === 'warning'
        ? AlertTriangle
        : CheckCircle2;

  return (
    <View
      style={[
        styles.insightRow,
        !isLast && { borderBottomWidth: 1, borderBottomColor: theme.border },
      ]}
    >
      <View style={[styles.insightIconBadge, { backgroundColor: bg, borderColor: fg + '33' }]}>
        <IconComponent size={15} color={fg} strokeWidth={2.2} />
      </View>
      <View style={styles.insightContent}>
        <ThemedText variant="bodySemibold" style={{ color: theme.text }}>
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
    <View style={[styles.imagePreviewWrapper, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      <Image
        source={{ uri }}
        style={styles.imagePreview}
        resizeMode="cover"
        accessibilityLabel="Selected image for OCR scan"
      />
      <View style={styles.imageOverlayBar}>
        <View style={styles.imageInfoRow}>
          <ImageIcon size={14} color={theme.text} strokeWidth={2} />
          <ThemedText variant="labelBold" color="text">
            Screenshot Attached
          </ThemedText>
        </View>
        <Pressable
          onPress={onRemove}
          style={[styles.imageRemoveBtn, { backgroundColor: theme.dangerSurface, borderColor: theme.danger + '40' }]}
          accessibilityLabel="Remove image"
          accessibilityRole="button"
        >
          <Trash2 size={13} color={theme.danger} strokeWidth={2} />
          <ThemedText variant="caption" style={{ color: theme.danger, fontWeight: '600' }}>
            Remove
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

// ─── Status Banner ────────────────────────────────────────────────────────────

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
  const IconComponent = type === 'error' ? AlertCircle : Info;

  return (
    <View
      style={[
        styles.statusBanner,
        { backgroundColor: bg, borderColor: fg + '33' },
      ]}
    >
      <IconComponent size={16} color={fg} strokeWidth={2} />
      <ThemedText variant="label" style={{ color: fg, flex: 1, lineHeight: 18 }}>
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
      setError(
        fromCamera
          ? 'Camera access permission denied. Enable it in device settings.'
          : 'Photo library permission denied. Enable it in device settings.'
      );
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
    setText('');
  };

  const removeImage = () => {
    setPickedImageUri(null);
    setPickedImageBase64(null);
    setExtractedText(null);
    setResult(null);
    setError(null);
  };

  // ─ Quick Sample Selector ──────────────────────────────────────────────────

  const applyPreset = (sampleText: string) => {
    removeImage();
    setText(sampleText);
    setResult(null);
    setError(null);
  };

  // ─ Main Analyze Flow ─────────────────────────────────────────────────────

  const analyze = async () => {
    if (!canAnalyze) return;

    setResult(null);
    setError(null);

    let analysisText = text.trim();

    // Step 1: OCR if image is attached and not extracted yet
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
      setError('No text found in payload to inspect.');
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

      if (!response.ok || data.error) {
        const msg = data.error?.message ?? `API error ${response.status}`;
        setError(`Inspection service error: ${msg}`);
        setAppState('error');
        return;
      }

      if (data.choices?.[0]?.message?.content) {
        let parsed: AnalysisResult;
        try {
          parsed = JSON.parse(data.choices[0].message.content);
        } catch {
          setError('Model output formatting anomaly. Please re-run scan.');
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

        // Fire live intelligence cross-check concurrently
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
        setError('No response from threat engine. Check connection or API token.');
        setAppState('error');
      }
    } catch (err) {
      setError('Network communication failure. Please verify connection and retry.');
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

  const analyzeLabel = (() => {
    if (appState === 'extracting-ocr') return 'Extracting Image Payload…';
    if (appState === 'analyzing') return 'Correlating Threat Vectors…';
    return 'Run Threat Analysis';
  })();

  return (
    <ThemedView style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ─ Header & Subtitle ────────────────────────────────────────── */}
          <View style={styles.header}>
            <View style={styles.headerBadgeRow}>
              <View style={[styles.statusIndicator, { backgroundColor: theme.accentSurface, borderColor: theme.accent + '33' }]}>
                <View style={[styles.statusDotLive, { backgroundColor: theme.accent }]} />
                <ThemedText variant="caption" style={{ color: theme.accent, fontWeight: '600' }}>
                  NEURAL DETECTION ENGINE
                </ThemedText>
              </View>
              <ThemedText variant="caption" color="textTertiary">
                LLAMA 3.1 • SAFE BROWSING • PHISHTANK
              </ThemedText>
            </View>

            <ThemedText variant="title" color="text" style={styles.titleText}>
              Threat Vector Analyzer
            </ThemedText>
            <ThemedText variant="body" color="textSecondary" style={styles.headerSub}>
              Inspect suspicious communications, URLs, SMS alerts, or screenshots for fraud and impersonation signatures.
            </ThemedText>
          </View>

          {/* ─ Presets / Quick Test Strip ───────────────────────────── */}
          <View style={styles.presetsSection}>
            <ThemedText variant="caption" color="textTertiary" style={styles.presetsLabel}>
              QUICK TEST SAMPLES:
            </ThemedText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetsScroll}
            >
              {PRESET_SAMPLES.map((sample, idx) => (
                <Pressable
                  key={idx}
                  onPress={() => applyPreset(sample.text)}
                  style={({ pressed }) => [
                    styles.presetChip,
                    {
                      backgroundColor: theme.surfaceSecondary,
                      borderColor: theme.border,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Sparkles size={11} color={theme.accent} strokeWidth={2} />
                  <ThemedText variant="caption" color="text" style={{ fontWeight: '500' }}>
                    {sample.label}
                  </ThemedText>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* ─ Image Preview (if image attached) ──────────────────────── */}
          {pickedImageUri && (
            <ImagePreview uri={pickedImageUri} onRemove={removeImage} />
          )}

          {/* ─ Extracted OCR Banner ───────────────────────────────────── */}
          {extractedText && !result && (
            <StatusBanner
              message="OCR text successfully extracted. Ready to execute threat analysis."
              type="info"
            />
          )}

          {/* ─ Input Workbench (hidden if image attached) ─────────────── */}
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
              {/* Card top toolbar */}
              <View style={[styles.inputToolbar, { borderBottomColor: theme.border }]}>
                <View style={styles.inputToolbarLeft}>
                  <FileText size={13} color={theme.textTertiary} strokeWidth={2} />
                  <ThemedText variant="caption" color="textTertiary" style={{ fontWeight: '600', letterSpacing: 0.5 }}>
                    PAYLOAD INSPECTION INPUT
                  </ThemedText>
                </View>
                <View style={styles.inputToolbarRight}>
                  {text.length > 0 && (
                    <Pressable
                      onPress={handleClear}
                      style={styles.clearBtn}
                      accessibilityLabel="Clear payload input"
                    >
                      <Trash2 size={12} color={theme.textTertiary} strokeWidth={2} />
                      <ThemedText variant="caption" color="textTertiary">
                        Clear
                      </ThemedText>
                    </Pressable>
                  )}
                </View>
              </View>

              <TextInput
                style={[styles.textInput, { color: theme.text }]}
                placeholder="Paste SMS message, suspicious email content, phishing link, or phone number…"
                placeholderTextColor={theme.textTertiary}
                multiline
                value={text}
                onChangeText={setText}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                textAlignVertical="top"
                accessibilityLabel="Message payload input"
              />

              <View style={[styles.inputFooter, { borderTopColor: theme.border }]}>
                <ThemedText variant="caption" color="textTertiary">
                  {text.length > 0 ? `${text.length} characters` : 'Supports raw SMS, WhatsApp, HTTP/HTTPS links'}
                </ThemedText>
                <ThemedText variant="caption" color="textTertiary" style={{ fontStyle: 'italic' }}>
                  End-to-end sanitized
                </ThemedText>
              </View>
            </View>
          )}

          {/* ─ OCR Action Row ─────────────────────────────────────────── */}
          <View style={styles.mediaActionsRow}>
            <Pressable
              onPress={() => pickImage(false)}
              style={({ pressed }) => [
                styles.mediaButton,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && { backgroundColor: theme.surfaceSecondary },
              ]}
              accessibilityRole="button"
            >
              <ImageIcon size={15} color={theme.textSecondary} strokeWidth={2} />
              <ThemedText variant="labelBold" color="textSecondary">
                {pickedImageUri ? 'Change Screenshot' : 'Upload Screenshot'}
              </ThemedText>
            </Pressable>

            <Pressable
              onPress={() => pickImage(true)}
              style={({ pressed }) => [
                styles.mediaButton,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && { backgroundColor: theme.surfaceSecondary },
              ]}
              accessibilityRole="button"
            >
              <Camera size={15} color={theme.textSecondary} strokeWidth={2} />
              <ThemedText variant="labelBold" color="textSecondary">
                Scan via Camera
              </ThemedText>
            </Pressable>
          </View>

          {/* ─ Primary Inspect Button ──────────────────────────────────── */}
          <PrimaryButton
            label={analyzeLabel}
            onPress={analyze}
            disabled={!canAnalyze}
            loading={isLoading}
          />

          {/* ─ Error Notification ─────────────────────────────────────── */}
          {error && <StatusBanner message={error} type="error" />}

          {/* ─ Analysis Verdict & Findings ────────────────────────────── */}
          {result && (
            <View style={styles.resultSection}>

              {/* Verdict Summary Hero Card */}
              <View
                style={[
                  styles.verdictCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor:
                      result.color === 'danger'
                        ? theme.danger + '40'
                        : result.color === 'warning'
                          ? theme.warning + '40'
                          : theme.border,
                  },
                ]}
              >
                <ThreatGauge score={result.score} color={result.color} />

                <View style={styles.verdictMeta}>
                  <RiskBadge level={result.level} color={result.color} />
                  <ThemedText variant="body" color="textSecondary" style={styles.verdictDesc}>
                    {result.color === 'safe'
                      ? 'No malicious patterns, typosquats, or phishing indicators detected.'
                      : result.color === 'warning'
                        ? 'Potential risk signals identified. Verify authenticity before acting.'
                        : 'Severe fraud characteristics detected. High probability of credential theft or scam.'}
                  </ThemedText>

                  {/* Telemetry pill tags */}
                  <View style={styles.telemetryTagRow}>
                    <View style={[styles.telemetryPill, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
                      <ThemedText variant="caption" color="textTertiary" style={styles.telemetryText}>
                        Llama 3.1-8B Heuristics
                      </ThemedText>
                    </View>
                    <View style={[styles.telemetryPill, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
                      <ThemedText variant="caption" color="textTertiary" style={styles.telemetryText}>
                        Zero-Trust Audit
                      </ThemedText>
                    </View>
                  </View>
                </View>
              </View>

              {/* Findings Section */}
              {result.insights.length > 0 && (
                <View style={styles.insightsSection}>
                  <View style={styles.sectionHeaderRow}>
                    <ThemedText variant="labelBold" color="textTertiary" style={styles.sectionTitle}>
                      THREAT SIGNALS & REASONING
                    </ThemedText>
                    <ThemedText variant="caption" color="textTertiary">
                      {result.insights.length} {result.insights.length === 1 ? 'FINDING' : 'FINDINGS'}
                    </ThemedText>
                  </View>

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

              {/* Extracted Text Details (OCR) */}
              {extractedText && (
                <View style={styles.insightsSection}>
                  <ThemedText variant="labelBold" color="textTertiary" style={styles.sectionTitle}>
                    EXTRACTED OCR PAYLOAD
                  </ThemedText>
                  <View style={[styles.extractedTextCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <ThemedText variant="code" color="textSecondary" style={styles.extractedText}>
                      {extractedText}
                    </ThemedText>
                  </View>
                </View>
              )}

              {/* Live Intelligence Panel */}
              {intelligence !== null && (
                <IntelligencePanel result={intelligence} />
              )}

              {/* Reset Action */}
              <Pressable
                onPress={handleClear}
                style={({ pressed }) => [
                  styles.resetScanBtn,
                  { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
                  pressed && { opacity: 0.7 },
                ]}
                accessibilityRole="button"
              >
                <RotateCcw size={14} color={theme.textSecondary} strokeWidth={2} />
                <ThemedText variant="labelBold" color="textSecondary">
                  Start New Inspection
                </ThemedText>
              </Pressable>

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
    paddingTop: Spacing.sp20,
    paddingBottom: Spacing.sp64 + Spacing.sp40,
    gap: Spacing.sp16,
  },

  // Header
  header: {
    gap: Spacing.sp8,
    marginBottom: Spacing.sp4,
  },
  headerBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sp8,
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    paddingHorizontal: Spacing.sp8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  statusDotLive: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  titleText: {
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  headerSub: {
    lineHeight: 22,
  },

  // Presets Strip
  presetsSection: {
    gap: Spacing.sp6,
  },
  presetsLabel: {
    letterSpacing: 0.6,
    fontSize: 10,
    marginLeft: 2,
  },
  presetsScroll: {
    gap: Spacing.sp8,
    paddingVertical: 2,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    paddingHorizontal: Spacing.sp10,
    paddingVertical: Spacing.sp6,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },

  // Image Preview
  imagePreviewWrapper: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  imagePreview: {
    width: '100%',
    height: 220,
  },
  imageOverlayBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.sp12,
  },
  imageInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
  },
  imageRemoveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp4,
    paddingHorizontal: Spacing.sp8,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },

  // Input Workbench
  inputCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  inputToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sp14,
    paddingVertical: Spacing.sp10,
    borderBottomWidth: 1,
  },
  inputToolbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
  },
  inputToolbarRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textInput: {
    minHeight: 130,
    maxHeight: 260,
    paddingTop: Spacing.sp14,
    paddingBottom: Spacing.sp12,
    paddingHorizontal: Spacing.sp14,
    fontSize: 15,
    lineHeight: 23,
  },
  inputFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.sp14,
    paddingVertical: Spacing.sp10,
    borderTopWidth: 1,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sp6,
    paddingVertical: 2,
  },

  // Media buttons
  mediaActionsRow: {
    flexDirection: 'row',
    gap: Spacing.sp10,
  },
  mediaButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sp8,
    height: 42,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.sp12,
  },

  // Primary Button
  primaryButtonWrapper: {
    width: '100%',
  },
  primaryButton: {
    height: 48,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sp20,
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sp8,
  },
  primaryButtonText: {
    color: '#070A12',
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  buttonDisabled: {
    opacity: 0.5,
  },

  // Status Banner
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp10,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sp12,
  },

  // Results Section
  resultSection: {
    gap: Spacing.sp16,
    marginTop: Spacing.sp8,
  },
  verdictCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp16,
    padding: Spacing.sp20,
  },
  gaugeWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  gaugeOuterRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gaugeCore: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verdictMeta: {
    flex: 1,
    gap: Spacing.sp8,
  },
  riskBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    paddingHorizontal: Spacing.sp10,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  verdictDesc: {
    lineHeight: 21,
  },
  telemetryTagRow: {
    flexDirection: 'row',
    gap: Spacing.sp6,
    flexWrap: 'wrap',
    marginTop: 2,
  },
  telemetryPill: {
    paddingHorizontal: Spacing.sp6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  telemetryText: {
    fontSize: 10,
    fontWeight: '500',
  },

  // Findings
  insightsSection: {
    gap: Spacing.sp8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitle: {
    letterSpacing: 0.8,
    fontSize: 11,
  },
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
    alignItems: 'flex-start',
  },
  insightIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  insightContent: {
    flex: 1,
    gap: Spacing.sp4,
  },
  insightDesc: {
    lineHeight: 19,
  },

  // Extracted text
  extractedTextCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.sp14,
  },
  extractedText: {
    lineHeight: 20,
    fontSize: 12,
  },

  // Reset Scan
  resetScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sp8,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginTop: Spacing.sp4,
  },
});
