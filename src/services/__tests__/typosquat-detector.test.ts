import { detectTyposquats } from '../typosquat-detector';

describe('detectTyposquats', () => {
  it('flags digraph homoglyph spoofing (rnicrosoft.com -> microsoft.com)', () => {
    const res = detectTyposquats('rnicrosoft.com');
    expect(res.findings).toHaveLength(1);
    expect(res.findings[0]).toMatchObject({
      domain: 'rnicrosoft.com',
      targetBrand: 'microsoft.com',
      matchType: 'visual-homoglyph',
    });
    expect(res.highestScore).toBeGreaterThanOrEqual(85);
  });

  it('flags digraph homoglyphs inside full URLs and messages (arnazon.com, vvalmart)', () => {
    const res = detectTyposquats('Verify order at https://arnazon.com/account immediately');
    expect(res.findings).toHaveLength(1);
    expect(res.findings[0].targetBrand).toBe('amazon.com');
    expect(res.findings[0].matchType).toBe('visual-homoglyph');
  });

  it('flags 1337 homoglyph substitutions (paypa1.com, g00gle.com)', () => {
    const res = detectTyposquats('Check https://paypa1.com and g00gle.com');
    expect(res.findings).toHaveLength(2);
    expect(res.findings.map((f) => f.targetBrand)).toEqual([
      'paypal.com',
      'google.com',
    ]);
  });

  it('flags Punycode xn-- and Cyrillic homoglyphs', () => {
    const puny = detectTyposquats('Visit https://xn--microsft-91a.com/login');
    expect(puny.findings).toHaveLength(1);
    expect(puny.findings[0].matchType).toBe('idn-homoglyph');

    // Uses Cyrillic 'о' (U+043E) inside microsoft.com
    const cyrillic = detectTyposquats('https://micr\u043esoft.com');
    expect(cyrillic.findings).toHaveLength(1);
    expect(cyrillic.findings[0].matchType).toBe('idn-homoglyph');
    expect(cyrillic.findings[0].targetBrand).toBe('microsoft.com');
  });

  it('flags small edit-distance typosquats (instagramm.com, microsft.com)', () => {
    const res = detectTyposquats('instagramm.com and microsft.com');
    expect(res.findings).toHaveLength(2);
    expect(res.findings.every((f) => f.matchType === 'typosquat')).toBe(true);
  });

  it('flags brand impersonation in hyphenated lure domains and subdomains', () => {
    const res = detectTyposquats(
      'https://wellsfargo-verify-alert.net/auth and https://paypal.com.verify-user.net',
    );
    expect(res.findings).toHaveLength(2);
    expect(res.findings.every((f) => f.matchType === 'brand-impersonation')).toBe(true);
  });

  it('does NOT falsely flag legitimate domains, subdomains, or normal messages', () => {
    const safeInputs = [
      'microsoft.com',
      'https://login.microsoft.com/auth',
      'https://accounts.google.com',
      'https://google.com',
      'https://github.com/Raiden117/ScamShield',
      'Hey, are we still meeting at morning coffee around 9am? Check morning.com if needed.',
      'Your verification code is 492817.',
    ];

    for (const input of safeInputs) {
      const res = detectTyposquats(input);
      expect(res.findings).toEqual([]);
      expect(res.highestScore).toBe(0);
    }
  });
});
