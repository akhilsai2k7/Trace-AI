import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'http';
import { createApp } from '../server.ts';
import {
  evaluateClaimantAnswersWithGemini,
  generateOwnershipQuestionsWithGemini,
} from '../server/geminiService.ts';
import { DEMO_FOUND_ITEMS, DEMO_LOST_ITEMS } from '../src/data/demoSeed.ts';
import {
  computeTokenSimilarity,
  detectDuplicateReport,
  getConfidenceTier,
  scoreLostFoundPair,
  validateImageUpload,
} from '../src/lib/matchingEngine.ts';

let server: Server;
let baseUrl = '';

beforeAll(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

describe('TRACE AI Matching Algorithm & Scoring', () => {
  it('scores the signature Black Backpack Lost vs Found pair as Strong potential match (>=85%)', () => {
    const lostBackpack = DEMO_LOST_ITEMS[0];
    const foundBackpack = DEMO_FOUND_ITEMS[0];
    const result = scoreLostFoundPair(lostBackpack, foundBackpack);

    expect(result.overallScore).toBeGreaterThanOrEqual(85);
    expect(result.confidenceLevel).toBe('strong');
    expect(result.imageScore).toBeGreaterThanOrEqual(80);
    expect(result.locationScore).toBeGreaterThanOrEqual(90);
    expect(result.categoryScore).toBe(100);
    expect(result.matchingReasons.length).toBeGreaterThan(0);
  });

  it('scores unrelated items (Backpack vs Leather Wallet) low', () => {
    const lostBackpack = DEMO_LOST_ITEMS[0];
    const foundWallet = DEMO_FOUND_ITEMS[3];
    const result = scoreLostFoundPair(lostBackpack, foundWallet);

    expect(result.overallScore).toBeLessThan(45);
    expect(['weak', 'low']).toContain(result.confidenceLevel);
  });

  it('maps numeric thresholds to the exact confidence tiers', () => {
    expect(getConfidenceTier(92).level).toBe('strong');
    expect(getConfidenceTier(74).level).toBe('possible');
    expect(getConfidenceTier(50).level).toBe('weak');
    expect(getConfidenceTier(25).level).toBe('low');
  });
});

describe('Description Matching & Synonyms', () => {
  it('matches synonyms like rucksack/backpack and crimson/red', () => {
    const sim = computeTokenSimilarity(
      'Black nylon backpack with red front zipper pull',
      'Black nylon rucksack with crimson front zip pull'
    );
    expect(sim.score).toBeGreaterThanOrEqual(75);
    expect(sim.sharedKeywords).toContain('backpack');
    expect(sim.sharedKeywords).toContain('red');
  });
});

describe('Image Upload & Duplicate Validation', () => {
  it('accepts valid JPEG/PNG/WebP images under 5MB', () => {
    expect(validateImageUpload({ type: 'image/jpeg', size: 1024 * 500 }).valid).toBe(true);
    expect(validateImageUpload({ type: 'image/png', size: 1024 * 1200 }).valid).toBe(true);
    expect(validateImageUpload({ type: 'image/webp', size: 1024 * 300 }).valid).toBe(true);
  });

  it('rejects disallowed MIME types, empty files, and oversized uploads', () => {
    expect(validateImageUpload({ type: 'application/pdf', size: 5000 }).valid).toBe(false);
    expect(validateImageUpload({ type: 'image/jpeg', size: 0 }).valid).toBe(false);
    expect(validateImageUpload({ type: 'image/jpeg', size: 6 * 1024 * 1024 }).valid).toBe(false);
  });

  it('detects duplicate reports and ignores distinct reports', () => {
    const dup = detectDuplicateReport(
      {
        itemName: 'Black Nylon Campus Backpack',
        category: 'Backpack',
        primaryColor: 'Black',
        location: 'Central Library',
        description:
          'Black matte nylon backpack with a bright red front zipper pull, side mesh bottle pocket.',
      },
      DEMO_LOST_ITEMS
    );
    expect(dup.isDuplicate).toBe(true);
    expect(dup.duplicateOfId).toBe('demo-lost-backpack');

    const unique = detectDuplicateReport(
      {
        itemName: 'Green Graphing Calculator',
        category: 'Electronics',
        primaryColor: 'Green',
        location: 'Engineering Laboratory',
        description: 'Texas Instruments TI-84 calculator with cracked battery cover.',
      },
      DEMO_LOST_ITEMS
    );
    expect(unique.isDuplicate).toBe(false);
  });
});

describe('Ownership Verification Safeguards', () => {
  it('never leaks private clues inside generated verification questions', async () => {
    const lost = DEMO_LOST_ITEMS[0];
    const found = DEMO_FOUND_ITEMS[0];
    const res = await generateOwnershipQuestionsWithGemini({
      lostItem: lost,
      foundItem: found,
      privateClues: lost.distinctiveFeatures || '',
      forceDemo: true,
    });
    expect(res.questions.length).toBeGreaterThanOrEqual(2);
    const joined = res.questions.join(' ');
    expect(joined).not.toContain('Aarav M. - Sec B');
  });

  it('marks brief answers as insufficient and detailed matching answers as approved_candidate', async () => {
    const lost = DEMO_LOST_ITEMS[0];
    const weak = await evaluateClaimantAnswersWithGemini({
      questions: ['What notebook is inside?'],
      answers: ['a book'],
      privateClues: lost.distinctiveFeatures || '',
      lostItem: lost,
      forceDemo: true,
    });
    expect(weak.decision).toBe('insufficient');

    const strong = await evaluateClaimantAnswersWithGemini({
      questions: [
        'What notebook is inside?',
        'What keychain is in the inner pocket?',
        'Where in Central Library?',
      ],
      answers: [
        'Spiral physics notebook labeled Aarav M. Sec B inside cover',
        'Silver keychain attached to the inner pocket',
        'Second floor quiet study tables near Central Library',
      ],
      privateClues: lost.distinctiveFeatures || '',
      lostItem: lost,
      forceDemo: true,
    });
    expect(strong.score).toBeGreaterThanOrEqual(70);
    expect(strong.decision).toBe('approved_candidate');
  });
});

describe('Backend API Endpoints, Auth & Input Validation', () => {
  it('returns healthy status from /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { status: string; service: string };
    expect(data.status).toBe('ok');
    expect(data.service).toBe('trace-ai');
  });

  it('rejects malformed Bearer tokens with 401', async () => {
    const res = await fetch(`${baseUrl}/api/investigate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid.jwt.token',
      },
      body: JSON.stringify({ lostItem: DEMO_LOST_ITEMS[0], foundItems: DEMO_FOUND_ITEMS }),
    });
    expect(res.status).toBe(401);
  });

  it('rejects invalid payloads and unsupported image MIME types with 400', async () => {
    const resInv = await fetch(`${baseUrl}/api/investigate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(resInv.status).toBe(400);

    const resImg = await fetch(`${baseUrl}/api/vision/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: 'AAAA',
        mimeType: 'image/svg+xml',
      }),
    });
    expect(resImg.status).toBe(400);
  });

  it('executes full 7-agent orchestration via POST /api/investigate', async () => {
    const res = await fetch(`${baseUrl}/api/investigate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lostItem: DEMO_LOST_ITEMS[0],
        foundItems: DEMO_FOUND_ITEMS,
        forceDemo: true,
      }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      agents: Array<{ agentName: string; status: string }>;
      topMatch?: { overallScore: number };
    };
    expect(data.agents.length).toBe(7);
    expect(data.topMatch?.overallScore).toBeGreaterThanOrEqual(85);
  });
});
