/**
 * OCR Service
 *
 * Sends a base64-encoded image to a vision-capable model via OpenRouter
 * and extracts any readable text from it. The extracted text is then
 * passed into the existing scam analyzer pipeline.
 *
 * Model cascade (tries in order, stops at first success):
 *   1. google/gemma-4-27b-it:free      — free, vision-capable
 *   2. google/gemma-4-31b-it:free      — free alternative
 *   3. google/gemini-2.5-flash-lite    — paid fallback, very cheap ($0.10/M)
 */

const MODEL_CASCADE = [
  'google/gemma-4-27b-it:free',
  'google/gemma-4-31b-it:free',
  'google/gemini-2.5-flash-lite',
] as const;

const SYSTEM_PROMPT = `You are an OCR assistant. Extract ALL readable text from the provided image.
Return ONLY the raw extracted text, exactly as it appears in the image.
Do NOT summarize, translate, or add any commentary.
If the image contains no readable text, return exactly: [NO_TEXT_FOUND]`;

export type OcrResult =
  | { success: true;  text: string; modelUsed: string }
  | { success: false; error: string };

// ─── Core API call (single model) ───────────────────────────────────────────

async function callVisionModel(
  model: string,
  base64: string,
  mimeType: string,
  apiKey: string,
): Promise<{ content: string } | { error: string }> {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type':  'application/json',
      'HTTP-Referer':  'https://scamshield.ai',
      'X-Title':       'ScamShield AI',
    },
    body: JSON.stringify({
      model,
      max_tokens: 400,   // OCR output is short — no need for the 65k default
      messages: [
        {
          role: 'system',
          content: SYSTEM_PROMPT,
        },
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: { url: `data:${mimeType};base64,${base64}` },
            },
            {
              type: 'text',
              text: 'Extract all text from this image.',
            },
          ],
        },
      ],
    }),
  });

  const data = await response.json();
  console.log(`[ScamShield OCR] Model: ${model} | Status: ${response.status}`);

  if (!response.ok || data.error) {
    const msg = data.error?.message ?? `HTTP ${response.status}`;
    console.warn(`[ScamShield OCR] ${model} failed: ${msg}`);
    return { error: msg };
  }

  const content: string = data.choices?.[0]?.message?.content?.trim() ?? '';
  return { content };
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Extracts text from a base64-encoded image.
 * Tries each model in the cascade until one succeeds.
 */
export async function extractTextFromImage(
  base64: string,
  mimeType: string = 'image/jpeg',
): Promise<OcrResult> {
  const apiKey = process.env.EXPO_PUBLIC_OPENROUTER_API_KEY;

  if (!apiKey || apiKey === 'your_openrouter_api_key_here') {
    return { success: false, error: 'API key not configured.' };
  }

  let lastError = 'Unknown error';

  for (const model of MODEL_CASCADE) {
    try {
      const result = await callVisionModel(model, base64, mimeType, apiKey);

      if ('error' in result) {
        lastError = result.error;
        continue; // try next model
      }

      const { content } = result;

      if (!content || content === '[NO_TEXT_FOUND]') {
        return { success: false, error: 'No readable text found in the image.' };
      }

      return { success: true, text: content, modelUsed: model };
    } catch (err) {
      console.error(`[ScamShield OCR] ${model} threw:`, err);
      lastError = 'Network error';
    }
  }

  return {
    success: false,
    error: `Could not extract text (all models failed). Last error: ${lastError}`,
  };
}
