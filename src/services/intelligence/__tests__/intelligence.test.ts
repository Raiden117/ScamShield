/**
 * Intelligence Service — Unit Tests (v2)
 *
 * Providers tested:
 *  1. Entity extractor (unchanged)
 *  2. OpenPhish provider — exact match, domain match, no-match, feed fetch failure, timeout
 *  3. Google Safe Browsing provider — matched, no-match, HTTP 400 (bad key), timeout, no key
 *  4. Orchestrator — not_performed, matched, dedup, unavailable, completedAt
 *
 * No real network calls are made; fetch and the feed cache are mocked throughout.
 *
 * Run:
 *   npm test
 */

// ─── All imports at top ───────────────────────────────────────────────────────

import { extractEntities } from '../../entity-extractor';
import {
  OpenPhishProvider,
  _setFeedCacheForTesting,
} from '../providers/openphish';
import { GoogleSafeBrowsingProvider } from '../providers/google-safe-browsing';
import { runIntelligence } from '../index';

// ─── Mock helpers ─────────────────────────────────────────────────────────────

function mockFetchJson(body: object, status = 200): jest.Mock {
  return jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
}

function mockFetchText(body: string, status = 200): jest.Mock {
  return jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
    json: async () => { throw new Error('not JSON'); },
  });
}

function mockFetchAbort(): jest.Mock {
  const err = new Error('AbortError');
  err.name = 'AbortError';
  return jest.fn().mockRejectedValue(err);
}

function mockFetchNetworkError(): jest.Mock {
  return jest.fn().mockRejectedValue(new Error('Network request failed'));
}

/** A small fake feed with two known phishing URLs. */
const FAKE_FEED_TEXT = [
  'http://evil-phish.example.com/login',
  'https://another-phish.bad.org/steal',
].join('\n');

/** Pre-built cache object matching the OpenPhish provider's internal type. */
function makeFakeCache(feedText: string) {
  const lines = feedText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const urls = new Set(lines);
  const hosts = new Set(
    lines.map((u) => {
      try { return new URL(u).hostname.toLowerCase(); } catch { return u; }
    }),
  );
  return { urls, hosts, fetchedAt: Date.now() };
}

// ─── 1. Entity extractor ─────────────────────────────────────────────────────

describe('extractEntities', () => {
  it('extracts a plain https URL', () => {
    const r = extractEntities('Click here: https://evil.example.com/phish?q=1');
    expect(r.urls).toEqual(['https://evil.example.com/phish?q=1']);
    expect(r.domains).toContain('evil.example.com');
  });

  it('extracts multiple URLs and deduplicates', () => {
    const r = extractEntities(
      'https://a.com and https://a.com and https://b.com',
    );
    expect(r.urls).toHaveLength(2);
  });

  it('extracts email address', () => {
    const r = extractEntities('Send details to support@bank.co.in');
    expect(r.emails).toContain('support@bank.co.in');
  });

  it('extracts phone numbers', () => {
    const r = extractEntities('Call +91-98765-43210 now!');
    expect(r.phones.some((p) => p.includes('9876543210'))).toBe(true);
  });

  it('returns empty arrays when nothing matches', () => {
    const r = extractEntities('Your OTP is 4321. Do not share.');
    expect(r.urls).toHaveLength(0);
  });

  it('preserves originalText unchanged', () => {
    const msg = '  Win $1000 at https://win.fake.com!  ';
    expect(extractEntities(msg).originalText).toBe(msg.trim());
  });
});

// ─── 2. OpenPhish provider ────────────────────────────────────────────────────

describe('OpenPhishProvider', () => {
  const provider = new OpenPhishProvider();

  beforeEach(() => {
    // Inject a pre-built fake cache so tests never hit the real network
    _setFeedCacheForTesting(makeFakeCache(FAKE_FEED_TEXT));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    _setFeedCacheForTesting(null);
  });

  it('returns exact match (confidence 0.90) for a URL in the feed', async () => {
    const result = await provider.checkUrl('http://evil-phish.example.com/login');
    expect(result.status).toBe('matched');
    expect(result.evidence[0].matchType).toBe('exact');
    expect(result.evidence[0].confidence).toBe(0.90);
    expect(result.evidence[0].verification).toBe('verified');
    expect(result.evidence[0].threatCategory).toBe('phishing');
  });

  it('returns domain match (confidence 0.65) when host matches but path differs', async () => {
    // Same host as feed entry, different path
    const result = await provider.checkUrl('http://evil-phish.example.com/other-page');
    expect(result.status).toBe('matched');
    expect(result.evidence[0].matchType).toBe('partial');
    expect(result.evidence[0].confidence).toBe(0.65);
    expect(result.evidence[0].matchedEntity).toBe('evil-phish.example.com');
  });

  it('returns no_match for a URL not in the feed', async () => {
    const result = await provider.checkUrl('https://safe-and-totally-legit.com/page');
    expect(result.status).toBe('no_match');
    expect(result.evidence).toHaveLength(0);
    expect(result.message).toMatch(/not found/i);
  });

  it('returns unavailable on feed fetch network error', async () => {
    _setFeedCacheForTesting(null); // invalidate cache to force a fetch
    global.fetch = mockFetchNetworkError() as any;
    const result = await provider.checkUrl('https://any.com');
    expect(result.status).toBe('unavailable');
    expect(result.message).toMatch(/Could not fetch/i);
  });

  it('returns unavailable on timeout', async () => {
    _setFeedCacheForTesting(null);
    global.fetch = mockFetchAbort() as any;
    const result = await provider.checkUrl('https://any.com');
    expect(result.status).toBe('unavailable');
    expect(result.message).toContain('timed out');
  });

  it('never throws — always returns a ProviderResult', async () => {
    _setFeedCacheForTesting(null);
    global.fetch = jest.fn().mockRejectedValue(new Error('catastrophic')) as any;
    await expect(provider.checkUrl('https://x.com')).resolves.toMatchObject({
      providerName: 'OpenPhish',
    });
  });
});

// ─── 3. Google Safe Browsing provider ────────────────────────────────────────

describe('GoogleSafeBrowsingProvider', () => {
  const API_KEY = 'test-api-key-123';
  const provider = new GoogleSafeBrowsingProvider(API_KEY);
  const TEST_URL = 'https://evil-malware-site.example.com';

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns matched with verified evidence when GSB flags the URL', async () => {
    global.fetch = mockFetchJson({
      matches: [
        {
          threatType: 'SOCIAL_ENGINEERING',
          platformType: 'ANY_PLATFORM',
          threat: { url: TEST_URL },
          cacheDuration: '300s',
          threatEntryType: 'URL',
        },
      ],
    }) as any;

    const result = await provider.checkUrl(TEST_URL);
    expect(result.status).toBe('matched');
    expect(result.evidence).toHaveLength(1);
    expect(result.evidence[0].verification).toBe('verified');
    expect(result.evidence[0].confidence).toBe(0.92);
    expect(result.evidence[0].matchType).toBe('exact');
    expect(result.evidence[0].threatCategory).toContain('Phishing');
  });

  it('returns no_match when GSB returns empty matches', async () => {
    global.fetch = mockFetchJson({}) as any; // empty body = no matches

    const result = await provider.checkUrl('https://safe-site.com');
    expect(result.status).toBe('no_match');
    expect(result.evidence).toHaveLength(0);
  });

  it('handles multiple threat matches (returns one evidence per match)', async () => {
    global.fetch = mockFetchJson({
      matches: [
        { threatType: 'MALWARE', platformType: 'ANY_PLATFORM', threat: { url: TEST_URL }, cacheDuration: '300s', threatEntryType: 'URL' },
        { threatType: 'SOCIAL_ENGINEERING', platformType: 'ANY_PLATFORM', threat: { url: TEST_URL }, cacheDuration: '300s', threatEntryType: 'URL' },
      ],
    }) as any;

    const result = await provider.checkUrl(TEST_URL);
    expect(result.status).toBe('matched');
    expect(result.evidence).toHaveLength(2);
  });

  it('returns unavailable on HTTP 400 (bad key) with a helpful message', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => 'API_KEY_INVALID',
    }) as any;

    const result = await provider.checkUrl(TEST_URL);
    expect(result.status).toBe('unavailable');
    expect(result.message).toMatch(/API key/i);
  });

  it('returns unavailable on timeout', async () => {
    global.fetch = mockFetchAbort() as any;
    const result = await provider.checkUrl(TEST_URL);
    expect(result.status).toBe('unavailable');
    expect(result.message).toContain('timed out');
  });

  it('returns error on malformed JSON', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => { throw new SyntaxError('Unexpected token'); },
      text: async () => 'bad',
    }) as any;

    const result = await provider.checkUrl(TEST_URL);
    expect(result.status).toBe('error');
  });

  it('never throws — always returns a ProviderResult', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('catastrophic')) as any;
    await expect(provider.checkUrl(TEST_URL)).resolves.toMatchObject({
      providerName: 'Google Safe Browsing',
    });
  });
});

// ─── 4. Orchestrator ─────────────────────────────────────────────────────────

describe('runIntelligence (orchestrator)', () => {
  beforeEach(() => {
    // Inject cached feed so orchestrator tests don't hit real network
    _setFeedCacheForTesting(makeFakeCache(FAKE_FEED_TEXT));
    // GSB key not set in test env → GSB provider excluded automatically
  });

  afterEach(() => {
    jest.restoreAllMocks();
    _setFeedCacheForTesting(null);
  });

  it('returns not_performed when no URLs are in the message', async () => {
    global.fetch = jest.fn() as any; // should NOT be called

    const result = await runIntelligence('Your OTP is 8821. Do not share with anyone.');
    expect(result.providers[0].status).toBe('not_performed');
    expect(result.evidence).toHaveLength(0);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('returns matched evidence for a known phishing URL', async () => {
    const result = await runIntelligence(
      'Claim your prize at http://evil-phish.example.com/login now!',
    );
    expect(result.evidence.length).toBeGreaterThan(0);
    expect(result.providers.some((p) => p.status === 'matched')).toBe(true);
  });

  it('deduplicates when the same URL appears twice in the message', async () => {
    // Feed has the URL → both occurrences yield the same evidence → dedup to 1
    const result = await runIntelligence(
      'Go to http://evil-phish.example.com/login and http://evil-phish.example.com/login',
    );
    expect(result.evidence.length).toBe(1);
  });

  it('records provider unavailability without throwing', async () => {
    _setFeedCacheForTesting(null); // force a real fetch attempt
    global.fetch = mockFetchNetworkError() as any;

    const result = await runIntelligence('Check https://some-url.com for prize');
    const unavailable = result.providers.filter((p) => p.status === 'unavailable');
    expect(unavailable.length).toBeGreaterThan(0);
    expect(result.evidence).toHaveLength(0);
  });

  it('always includes a completedAt ISO timestamp', async () => {
    const result = await runIntelligence('https://example.com');
    expect(result.completedAt).toBeTruthy();
    expect(new Date(result.completedAt).getTime()).toBeLessThanOrEqual(Date.now());
  });
});
