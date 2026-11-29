import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Info,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from '@/components/icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IntelligencePanel } from '@/components/intelligence-panel';
import { extractTextFromImage } from '@/services/ocr';
import { runIntelligence } from '@/services/intelligence';
import { detectTyposquats } from '@/services/typosquat-detector';
import type { IntelligenceResult } from '@/services/intelligence/types';
import {
  Fonts,
  Motion,
  Radius,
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

// ─── Primary CTA Button ──────────────────────────────────────────────────────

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
  const isDisabled = Boolean(disabled || loading);

  const onPressIn = () =>
    Animated.timing(scale, {
      toValue: 0.985,
      duration: Motion.micro,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  const onPressOut = () =>
    Animated.timing(scale, {
      toValue: 1,
      duration: Motion.fast,
      useNativeDriver: Platform.OS !== 'web',
    }).start();

  return (
    <Animated.View style={[{ transform: [{ scale }] }, styles.primaryButtonWrapper]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={isDisabled}
        style={(state) => {
          const hovered = (state as { hovered?: boolean }).hovered;
          return [
            styles.primaryButton,
            { backgroundColor: theme.accent },
            Platform.OS === 'web' && !isDisabled && ({ cursor: 'pointer' } as any),
            hovered && !isDisabled && { opacity: 0.92 },
            isDisabled && styles.buttonDisabled,
          ];
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {loading ? (
          <View style={styles.buttonInner}>
            <ActivityIndicator color={theme.textInverse} size="small" />
            <ThemedText
              variant="bodySemibold"
              style={[styles.primaryButtonText, { color: theme.textInverse }]}
            >
              {label}
            </ThemedText>
          </View>
        ) : (
          <View style={styles.buttonInner}>
            <ShieldCheck size={17} color={theme.textInverse} strokeWidth={2.3} />
            <ThemedText
              variant="bodySemibold"
              style={[styles.primaryButtonText, { color: theme.textInverse }]}
            >
              {label}
            </ThemedText>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

// ─── Risk Badge ───────────────────────────────────────────────────────────────

function RiskBadge({ level, color }: { level: string; color: RiskLevel }) {
  const theme = useTheme();
  const bg = (theme as any)[`${color}Surface`] ?? theme.surfaceSecondary;
  const fg = (theme as any)[color] ?? theme.accent;
  const textFg = (theme as any)[`${color}Text`] ?? fg;

  const IconComponent =
    color === 'danger'
      ? ShieldAlert
      : color === 'warning'
        ? AlertTriangle
        : ShieldCheck;

  return (
    <View style={[styles.riskBadge, { backgroundColor: bg, borderColor: fg + '40' }]}>
      <IconComponent size={13} color={fg} strokeWidth={2.2} />
      <ThemedText variant="labelBold" style={[styles.riskBadgeText, { color: textFg }]}>
        {level.toUpperCase()}
      </ThemedText>
    </View>
  );
}

// ─── Verdict Scorecard ────────────────────────────────────────────────────────

function VerdictScorecard({
  result,
  hasOcrSource,
}: {
  result: AnalysisResult;
  hasOcrSource: boolean;
}) {
  const theme = useTheme();
  const statusColor = (theme as any)[result.color] as string;
  const meterPercent = Math.min(Math.max(result.score, 2), 100);

  const verdictDescription =
    result.color === 'safe'
      ? 'No malicious patterns, typosquats, or phishing indicators detected.'
      : result.color === 'warning'
        ? 'Potential risk signals identified. Verify authenticity before acting.'
        : 'Severe fraud characteristics detected. High probability of credential theft or scam.';

  return (
    <View
      style={[
        styles.verdictCard,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          borderLeftColor: statusColor,
        },
      ]}
    >
      {/* Top row: Classification badge + tabular monospace Risk Index */}
      <View style={styles.verdictTopRow}>
        <RiskBadge level={result.level} color={result.color} />

        <View style={styles.scoreReadout}>
          <ThemedText
            style={[
              styles.scoreValue,
              { color: statusColor },
            ]}
          >
            {result.score}
          </ThemedText>
          <ThemedText
            variant="caption"
            color="textTertiary"
            style={styles.scoreDenominator}
          >
            / 100
          </ThemedText>
        </View>
      </View>

      {/* Thin horizontal segmented risk meter bar */}
      <View style={styles.meterSection}>
        <View style={[styles.meterTrack, { backgroundColor: theme.border }]}>
          <View
            style={[
              styles.meterFill,
              {
                width: `${meterPercent}%`,
                backgroundColor: statusColor,
              },
            ]}
          />
        </View>
      </View>

      {/* Verdict explanation */}
      <ThemedText variant="body" color="textSecondary" style={styles.verdictDesc}>
        {verdictDescription}
      </ThemedText>

      {/* Clean metadata row */}
      <View style={[styles.verdictMetaRow, { borderTopColor: theme.borderSubtle }]}>
        <View style={styles.verdictMetaItem}>
          <ThemedText variant="caption" color="textTertiary" style={styles.metaLabel}>
            RISK INDEX
          </ThemedText>
          <ThemedText variant="caption" color="textSecondary" style={styles.metaMono}>
            {result.score}/100
          </ThemedText>
        </View>

        <ThemedText variant="caption" color="textTertiary" style={styles.metaMono}>
          ·
        </ThemedText>

        <View style={styles.verdictMetaItem}>
          <ThemedText variant="caption" color="textTertiary" style={styles.metaLabel}>
            FINDINGS
          </ThemedText>
          <ThemedText variant="caption" color="textSecondary" style={styles.metaMono}>
            {result.insights.length}
          </ThemedText>
        </View>

        {hasOcrSource && (
          <>
            <ThemedText variant="caption" color="textTertiary" style={styles.metaMono}>
              ·
            </ThemedText>
            <View style={styles.verdictMetaItem}>
              <ThemedText variant="caption" color="textTertiary" style={styles.metaLabel}>
                SOURCE
              </ThemedText>
              <ThemedText variant="caption" color="textSecondary" style={styles.metaMono}>
                OCR
              </ThemedText>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

// ─── Insight Row ──────────────────────────────────────────────────────────────

function InsightRow({ insight, isLast }: { insight: AnalysisInsight; isLast: boolean }) {
  const theme = useTheme();
  const fg = (theme as any)[insight.type] as string;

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
      <View style={styles.insightIconWrap}>
        <IconComponent size={16} color={fg} strokeWidth={2.1} />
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
        style={[styles.imagePreview, { backgroundColor: theme.surfaceSecondary }]}
        resizeMode="cover"
        accessibilityLabel="Selected image for OCR scan"
      />
      <View style={[styles.imageOverlayBar, { borderTopColor: theme.border }]}>
        <View style={styles.imageInfoRow}>
          <ImageIcon size={14} color={theme.textSecondary} strokeWidth={2} />
          <ThemedText variant="labelBold" color="text">
            Screenshot Attached
          </ThemedText>
        </View>
        <Pressable
          onPress={onRemove}
          style={(state) => {
            const hovered = (state as { hovered?: boolean }).hovered;
            return [
              styles.imageRemoveBtn,
              {
                backgroundColor: theme.dangerSurface,
                borderColor: theme.danger + '40',
              },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              (state.pressed || hovered) && { opacity: 0.8 },
            ];
          }}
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
  const borderFg = type === 'error' ? theme.danger : theme.accent;
  const IconComponent = type === 'error' ? AlertCircle : Info;

  return (
    <View
      style={[
        styles.statusBanner,
        { backgroundColor: bg, borderColor: borderFg + '38' },
      ]}
    >
      <IconComponent size={16} color={fg} strokeWidth={2} />
      <ThemedText variant="label" style={{ color: fg, flex: 1, lineHeight: 19 }}>
        {message}
      </ThemedText>
    </View>
  );
}

// ─── Loading Progress Card ────────────────────────────────────────────────────

function LoadingProgressCard({
  stage,
  hasImage,
}: {
  stage: AppState;
  hasImage: boolean;
}) {
  const theme = useTheme();
  const isOcr = stage === 'extracting-ocr';

  return (
    <View
      style={[
        styles.loadingCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={styles.loadingHeader}>
        <View style={styles.loadingHeaderLeft}>
          <ActivityIndicator color={theme.accent} size="small" />
          <ThemedText variant="bodySemibold" color="text">
            {isOcr ? 'Extracting Image Text…' : 'Analyzing Message Payload…'}
          </ThemedText>
        </View>
        <ThemedText variant="caption" color="accentText" style={styles.metaMono}>
          {hasImage ? (isOcr ? 'STAGE 1/2' : 'STAGE 2/2') : 'ACTIVE'}
        </ThemedText>
      </View>

      <ThemedText variant="label" color="textSecondary" style={styles.loadingSubtitle}>
        {isOcr
          ? 'Reading text content from the attached screenshot before threat classification.'
          : 'Evaluating phishing signals, urgency indicators, and domain patterns.'}
      </ThemedText>

      <View style={[styles.stageList, { borderTopColor: theme.borderSubtle }]}>
        {hasImage && (
          <View style={styles.stageItem}>
            <View
              style={[
                styles.stageDot,
                {
                  backgroundColor: isOcr ? theme.accent : theme.safe,
                },
              ]}
            />
            <ThemedText
              variant="caption"
              color={isOcr ? 'text' : 'textSecondary'}
              style={styles.stageText}
            >
              OCR screenshot extraction
            </ThemedText>
            <ThemedText
              variant="caption"
              style={[
                styles.metaMono,
                { color: isOcr ? theme.accentText : theme.safeText },
              ]}
            >
              {isOcr ? 'IN PROGRESS' : 'DONE'}
            </ThemedText>
          </View>
        )}

        <View style={styles.stageItem}>
          <View
            style={[
              styles.stageDot,
              {
                backgroundColor: isOcr ? theme.border : theme.accent,
              },
            ]}
          />
          <ThemedText
            variant="caption"
            color={isOcr ? 'textTertiary' : 'text'}
            style={styles.stageText}
          >
            Heuristic threat classification
          </ThemedText>
          <ThemedText
            variant="caption"
            style={[
              styles.metaMono,
              { color: isOcr ? theme.textTertiary : theme.accentText },
            ]}
          >
            {isOcr ? 'QUEUED' : 'IN PROGRESS'}
          </ThemedText>
        </View>
      </View>

      {/* Restrained static skeleton placeholders */}
      <View style={styles.skeletonGroup}>
        <View style={[styles.skeletonBar, { width: '100%', height: 4, backgroundColor: theme.borderSubtle }]} />
        <View style={[styles.skeletonBar, { width: '78%', height: 10, backgroundColor: theme.surfaceSecondary }]} />
        <View style={[styles.skeletonBar, { width: '56%', height: 10, backgroundColor: theme.surfaceSecondary }]} />
      </View>
    </View>
  );
}

// ─── Idle Inspection Panel (Wide Screens) ─────────────────────────────────────

function IdleInspectionPanel() {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.idleCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View
        style={[
          styles.idleIconWrap,
          { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
        ]}
      >
        <Shield size={18} color={theme.textSecondary} strokeWidth={1.8} />
      </View>

      <View style={styles.idleCopy}>
        <ThemedText variant="bodySemibold" color="text">
          No active scan
        </ThemedText>
        <ThemedText variant="label" color="textSecondary" style={styles.idleDesc}>
          Paste a suspicious message, URL, or screenshot to inspect risk indicators and verify links against live threat feeds.
        </ThemedText>
      </View>

      <View style={[styles.idleChecklist, { borderTopColor: theme.borderSubtle }]}>
        <View style={styles.idleCheckItem}>
          <View style={[styles.idleDot, { backgroundColor: theme.textTertiary }]} />
          <ThemedText variant="caption" color="textTertiary">
            Risk Index (0–100) and severity classification
          </ThemedText>
        </View>
        <View style={styles.idleCheckItem}>
          <View style={[styles.idleDot, { backgroundColor: theme.textTertiary }]} />
          <ThemedText variant="caption" color="textTertiary">
            Impersonation, urgency, and domain heuristic signals
          </ThemedText>
        </View>
        <View style={styles.idleCheckItem}>
          <View style={[styles.idleDot, { backgroundColor: theme.textTertiary }]} />
          <ThemedText variant="caption" color="textTertiary">
            Live cross-check against external URL threat feeds
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function AnalyzerScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { addHistoryItem } = useHistory();

  const contentWidth = Platform.OS === 'web' && width >= 768 ? width - 236 : width;
  const isWide = contentWidth >= 860;
  const isCompact = contentWidth < 480;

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

  // Entrance animation for results
  const resultAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (result) {
      resultAnim.setValue(0);
      Animated.timing(resultAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    } else {
      resultAnim.setValue(0);
    }
  }, [result, resultAnim]);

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
- Typosquatted or homoglyph domains, even when submitted alone: letter doubling (instagramm.com), digit/symbol substitution (g00gle.com, amaz0n.com, paypa1.com), visual digraph spoofs (rnicrosoft.com mimicking microsoft.com via "rn"->"m", arnazon.com, vvalmart.com), or Punycode/Unicode lookalikes (xn--)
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

        // Deterministic homoglyph & typosquatting enforcement (prevents LLM token-blindness bypasses like rnicrosoft.com)
        const typosquat = detectTyposquats(analysisText);
        if (typosquat.findings.length > 0) {
          const deterministicInsights: AnalysisInsight[] = typosquat.findings.map((f) => ({
            title: f.title,
            desc: f.desc,
            type: 'danger',
          }));
          const nonSafeLlmInsights = Array.isArray(parsed.insights)
            ? parsed.insights.filter((insight) => insight.type !== 'safe')
            : [];
          const mergedScore = Math.max(parsed.score ?? 0, typosquat.highestScore);
          parsed = {
            score: mergedScore,
            level:
              mergedScore >= 61
                ? 'High Risk'
                : mergedScore >= 26
                  ? 'Moderate Risk'
                  : 'Safe',
            color:
              mergedScore >= 61
                ? 'danger'
                : mergedScore >= 26
                  ? 'warning'
                  : 'safe',
            insights: [...deterministicInsights, ...nonSafeLlmInsights],
          };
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
    } catch {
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
    if (appState === 'extracting-ocr') return 'Extracting Image Text…';
    if (appState === 'analyzing') return 'Analyzing Message…';
    return 'Analyze Message';
  })();

  const showRightColumn = isWide || Boolean(error) || isLoading || Boolean(result);

  return (
    <ThemedView style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingHorizontal: isCompact ? Spacing.sp16 : Spacing.sp24,
              paddingTop: isWide ? Spacing.sp24 : Spacing.sp16,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ─ Header ──────────────────────────────────────────────────────── */}
          <View style={styles.header}>
            <ThemedText variant="title" color="text" style={styles.titleText}>
              Threat Vector Analyzer
            </ThemedText>
            <ThemedText variant="body" color="textSecondary" style={styles.headerSub}>
              Inspect suspicious communications, URLs, SMS alerts, or screenshots for fraud and impersonation signatures.
            </ThemedText>
          </View>

          {/* ─ Responsive Two-Column Workbench ────────────────────────────── */}
          <View style={[styles.workbench, isWide && styles.workbenchWide]}>

            {/* ── Left Column: Payload Input & Controls ───────────────────── */}
            <View style={isWide ? styles.leftColumnWide : styles.columnNarrow}>

              {/* Image Preview (if image attached) */}
              {pickedImageUri && (
                <ImagePreview uri={pickedImageUri} onRemove={removeImage} />
              )}

              {/* Extracted OCR Banner */}
              {extractedText && !result && (
                <StatusBanner
                  message="OCR text successfully extracted. Ready to execute threat analysis."
                  type="info"
                />
              )}

              {/* Message Payload Input Card (hidden if image attached) */}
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
                      <ThemedText variant="caption" color="textTertiary" style={styles.toolbarLabel}>
                        MESSAGE PAYLOAD
                      </ThemedText>
                    </View>

                    <View style={styles.inputToolbarRight}>
                      <ThemedText variant="caption" color="textTertiary" style={styles.metaMono}>
                        {text.length} chars
                      </ThemedText>
                      {text.length > 0 && (
                        <Pressable
                          onPress={handleClear}
                          style={(state) => {
                            const hovered = (state as { hovered?: boolean }).hovered;
                            return [
                              styles.clearBtn,
                              {
                                borderColor: theme.border,
                                backgroundColor: hovered ? theme.surfaceSecondary : 'transparent',
                              },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                              state.pressed && { opacity: 0.7 },
                            ];
                          }}
                          accessibilityLabel="Clear payload input"
                          accessibilityRole="button"
                        >
                          <X size={12} color={theme.textSecondary} strokeWidth={2} />
                          <ThemedText variant="caption" color="textSecondary" style={{ fontWeight: '500' }}>
                            Clear
                          </ThemedText>
                        </Pressable>
                      )}
                    </View>
                  </View>

                  <TextInput
                    style={[
                      styles.textInput,
                      {
                        color: theme.text,
                        minHeight: isWide ? 156 : 132,
                      },
                      Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                    ]}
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

                  <View style={[styles.inputFooter, { borderTopColor: theme.borderSubtle }]}>
                    <ThemedText variant="caption" color="textTertiary">
                      Supports SMS, email excerpts, and HTTP/HTTPS URLs
                    </ThemedText>
                  </View>
                </View>
              )}

              {/* Quick Test Samples Strip */}
              <View style={styles.presetsSection}>
                <ThemedText variant="caption" color="textTertiary" style={styles.presetsLabel}>
                  QUICK TEST SAMPLES
                </ThemedText>
                <View style={styles.presetsWrap}>
                  {PRESET_SAMPLES.map((sample, idx) => (
                    <Pressable
                      key={idx}
                      onPress={() => applyPreset(sample.text)}
                      style={(state) => {
                        const hovered = (state as { hovered?: boolean }).hovered;
                        return [
                          styles.presetChip,
                          {
                            minHeight: isWide ? 34 : 44,
                            backgroundColor: hovered ? theme.surfaceSecondary : theme.surface,
                            borderColor: hovered ? theme.textTertiary : theme.border,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          state.pressed && { opacity: 0.75 },
                        ];
                      }}
                      accessibilityRole="button"
                    >
                      <Terminal size={12} color={theme.textTertiary} strokeWidth={2} />
                      <ThemedText variant="caption" color="textSecondary" style={styles.presetText}>
                        {sample.label}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* OCR Upload / Camera Row */}
              <View style={styles.mediaActionsRow}>
                <Pressable
                  onPress={() => pickImage(false)}
                  style={(state) => {
                    const hovered = (state as { hovered?: boolean }).hovered;
                    return [
                      styles.mediaButton,
                      {
                        backgroundColor: hovered ? theme.surfaceSecondary : theme.surface,
                        borderColor: theme.border,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      state.pressed && { backgroundColor: theme.surfaceElevated },
                    ];
                  }}
                  accessibilityRole="button"
                >
                  <ImageIcon size={15} color={theme.textSecondary} strokeWidth={2} />
                  <ThemedText variant="labelBold" color="textSecondary">
                    {pickedImageUri ? 'Change Screenshot' : 'Upload Screenshot'}
                  </ThemedText>
                </Pressable>

                <Pressable
                  onPress={() => pickImage(true)}
                  style={(state) => {
                    const hovered = (state as { hovered?: boolean }).hovered;
                    return [
                      styles.mediaButton,
                      {
                        backgroundColor: hovered ? theme.surfaceSecondary : theme.surface,
                        borderColor: theme.border,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      state.pressed && { backgroundColor: theme.surfaceElevated },
                    ];
                  }}
                  accessibilityRole="button"
                >
                  <Camera size={15} color={theme.textSecondary} strokeWidth={2} />
                  <ThemedText variant="labelBold" color="textSecondary">
                    Scan via Camera
                  </ThemedText>
                </Pressable>
              </View>

              {/* Primary CTA Button */}
              <PrimaryButton
                label={analyzeLabel}
                onPress={analyze}
                disabled={!canAnalyze}
                loading={isLoading}
              />
            </View>

            {/* ── Right Column: Inspection Output & Intelligence ─────────── */}
            {showRightColumn && (
              <View style={isWide ? styles.rightColumnWide : styles.columnNarrow}>

                {/* Error Banner */}
                {error && <StatusBanner message={error} type="error" />}

                {/* Loading Progress Card */}
                {isLoading && (
                  <LoadingProgressCard
                    stage={appState}
                    hasImage={Boolean(pickedImageUri)}
                  />
                )}

                {/* Analysis Results (with subtle fade + 6px slide entrance) */}
                {result && (
                  <Animated.View
                    style={[
                      styles.resultSection,
                      {
                        opacity: resultAnim,
                        transform: [
                          {
                            translateY: resultAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [6, 0],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    {/* Structured Verdict Scorecard */}
                    <VerdictScorecard
                      result={result}
                      hasOcrSource={Boolean(extractedText)}
                    />

                    {/* Threat Signals & Reasoning */}
                    {result.insights.length > 0 && (
                      <View style={styles.insightsSection}>
                        <View style={styles.sectionHeaderRow}>
                          <ThemedText variant="labelBold" color="textTertiary" style={styles.sectionTitle}>
                            THREAT SIGNALS & REASONING
                          </ThemedText>
                          <ThemedText variant="caption" color="textTertiary" style={styles.metaMono}>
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

                    {/* Extracted OCR Payload */}
                    {extractedText && (
                      <View style={styles.insightsSection}>
                        <ThemedText variant="labelBold" color="textTertiary" style={styles.sectionTitle}>
                          EXTRACTED OCR PAYLOAD
                        </ThemedText>
                        <View
                          style={[
                            styles.extractedTextCard,
                            {
                              backgroundColor: theme.surfaceSecondary,
                              borderColor: theme.border,
                            },
                          ]}
                        >
                          <ThemedText
                            variant="code"
                            color="textSecondary"
                            style={styles.extractedText}
                            selectable
                          >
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
                      style={(state) => {
                        const hovered = (state as { hovered?: boolean }).hovered;
                        return [
                          styles.resetScanBtn,
                          {
                            backgroundColor: hovered ? theme.surfaceSecondary : theme.surface,
                            borderColor: theme.border,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          state.pressed && { opacity: 0.75 },
                        ];
                      }}
                      accessibilityRole="button"
                    >
                      <RotateCcw size={14} color={theme.textSecondary} strokeWidth={2} />
                      <ThemedText variant="labelBold" color="textSecondary">
                        Start New Inspection
                      </ThemedText>
                    </Pressable>
                  </Animated.View>
                )}

                {/* Wide-Screen Idle Inspection Placeholder */}
                {isWide && !isLoading && !result && !error && (
                  <IdleInspectionPanel />
                )}

              </View>
            )}
          </View>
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
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: Spacing.sp64 + Spacing.sp32,
    gap: Spacing.sp20,
  },

  // Header
  header: {
    gap: Spacing.sp6,
  },
  titleText: {
    letterSpacing: -0.4,
  },
  headerSub: {
    maxWidth: 680,
    lineHeight: 21,
  },

  // Responsive Workbench Grid
  workbench: {
    flexDirection: 'column',
    gap: Spacing.sp20,
  },
  workbenchWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sp24,
  },
  leftColumnWide: {
    flex: 1.05,
    minWidth: 0,
    gap: Spacing.sp14,
  },
  rightColumnWide: {
    flex: 0.95,
    minWidth: 0,
    gap: Spacing.sp16,
  },
  columnNarrow: {
    width: '100%',
    gap: Spacing.sp14,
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
    borderTopWidth: 1,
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
    paddingHorizontal: Spacing.sp10,
    minHeight: 32,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },

  // Input Workbench Card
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
    gap: Spacing.sp8,
  },
  inputToolbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
  },
  toolbarLabel: {
    fontWeight: '600',
    letterSpacing: 0.6,
    fontSize: 11,
  },
  inputToolbarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp10,
  },
  textInput: {
    maxHeight: 280,
    paddingTop: Spacing.sp14,
    paddingBottom: Spacing.sp12,
    paddingHorizontal: Spacing.sp14,
    fontFamily: Fonts?.sans,
    fontSize: 14,
    lineHeight: 22,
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
    paddingHorizontal: Spacing.sp8,
    minHeight: 26,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },

  // Presets Strip
  presetsSection: {
    gap: Spacing.sp8,
  },
  presetsLabel: {
    letterSpacing: 0.7,
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 2,
  },
  presetsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sp8,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    paddingHorizontal: Spacing.sp10,
    paddingVertical: Spacing.sp6,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  presetText: {
    fontWeight: '500',
  },

  // Media buttons
  mediaActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sp10,
  },
  mediaButton: {
    flex: 1,
    minWidth: 150,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sp8,
    minHeight: 44,
    paddingVertical: Spacing.sp10,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.sp12,
  },

  // Primary CTA Button
  primaryButtonWrapper: {
    width: '100%',
  },
  primaryButton: {
    minHeight: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sp20,
    paddingVertical: Spacing.sp12,
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sp8,
  },
  primaryButtonText: {
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  buttonDisabled: {
    opacity: 0.45,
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

  // Loading Progress Card
  loadingCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.sp16,
    gap: Spacing.sp12,
  },
  loadingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sp8,
  },
  loadingHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp10,
    flex: 1,
  },
  loadingSubtitle: {
    lineHeight: 19,
  },
  stageList: {
    paddingTop: Spacing.sp10,
    borderTopWidth: 1,
    gap: Spacing.sp8,
  },
  stageItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp8,
  },
  stageDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  stageText: {
    flex: 1,
  },
  skeletonGroup: {
    gap: Spacing.sp8,
    paddingTop: Spacing.sp4,
  },
  skeletonBar: {
    borderRadius: Radius.sm,
  },

  // Idle Inspection Panel
  idleCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.sp24,
    gap: Spacing.sp14,
  },
  idleIconWrap: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  idleCopy: {
    gap: Spacing.sp6,
  },
  idleDesc: {
    lineHeight: 20,
  },
  idleChecklist: {
    paddingTop: Spacing.sp14,
    borderTopWidth: 1,
    gap: Spacing.sp8,
  },
  idleCheckItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp8,
  },
  idleDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },

  // Results Section
  resultSection: {
    gap: Spacing.sp16,
  },
  verdictCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderLeftWidth: 3,
    padding: Spacing.sp20,
    gap: Spacing.sp12,
  },
  verdictTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sp12,
  },
  riskBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    paddingHorizontal: Spacing.sp10,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  riskBadgeText: {
    fontSize: 11,
    letterSpacing: 0.4,
  },
  scoreReadout: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  scoreValue: {
    fontFamily: Fonts?.mono,
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 30,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  scoreDenominator: {
    fontFamily: Fonts?.mono,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  meterSection: {
    width: '100%',
  },
  meterTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 2,
  },
  verdictDesc: {
    lineHeight: 21,
  },
  verdictMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sp10,
    paddingTop: Spacing.sp10,
    borderTopWidth: 1,
  },
  verdictMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
  },
  metaLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  metaMono: {
    fontFamily: Fonts?.mono,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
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
    gap: Spacing.sp12,
    paddingVertical: Spacing.sp14,
    paddingHorizontal: Spacing.sp16,
    alignItems: 'flex-start',
  },
  insightIconWrap: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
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
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sp14,
  },
  extractedText: {
    lineHeight: 19,
    fontSize: 12,
  },

  // Reset Scan
  resetScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sp8,
    minHeight: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.sp16,
  },
});
