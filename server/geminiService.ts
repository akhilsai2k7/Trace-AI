import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { FoundItem, LostItem, VisualFingerprint } from '../src/types/trace.ts';
import { computeTokenSimilarity } from '../src/lib/matchingEngine.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isGeminiConfigured(): boolean {
  return getGeminiClient() !== null;
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 450 * Math.pow(2, i)));
      }
    }
  }
  throw lastError;
}

export async function analyzeImageWithGemini(params: {
  imageBase64?: string;
  mimeType?: string;
  contextHint?: string;
  forceDemo?: boolean;
}): Promise<{
  fingerprint: VisualFingerprint;
  suggestedDescription: string;
  mode: 'gemini' | 'demo';
  model: string;
}> {
  const ai = params.forceDemo ? null : getGeminiClient();

  if (!ai || !params.imageBase64 || !params.mimeType) {
    // Deterministic Demo Mode fallback when API key is not configured or Demo Mode is selected
    const hint = (params.contextHint || '').toLowerCase();
    const isBackpack = hint.includes('backpack') || hint.includes('bag');
    const isEarbuds = hint.includes('earbud') || hint.includes('airpod');
    const isBottle = hint.includes('bottle') || hint.includes('flask');
    const isWallet = hint.includes('wallet') || hint.includes('card');

    const fingerprint: VisualFingerprint = isBackpack
      ? {
          category: 'Backpack',
          primary_color: 'Black',
          secondary_color: 'Red',
          shape: 'Rectangular',
          brand: 'Unknown',
          visible_features: ['Red front zipper pull', 'Side mesh pocket', 'Two padded shoulder straps'],
          confidence: 94,
          analyzedBy: 'demo',
        }
      : isEarbuds
        ? {
            category: 'Audio',
            primary_color: 'White',
            secondary_color: 'Blue',
            shape: 'Rounded compact case',
            brand: 'Unknown',
            visible_features: ['Braided cobalt lanyard loop', 'Matte charging hinge'],
            confidence: 91,
            analyzedBy: 'demo',
          }
        : isBottle
          ? {
              category: 'Bottle',
              primary_color: 'Navy',
              secondary_color: 'Silver',
              shape: 'Cylindrical',
              brand: 'Unknown',
              visible_features: ['Brushed steel loop cap', 'Matte insulated cylinder'],
              confidence: 93,
              analyzedBy: 'demo',
            }
          : isWallet
            ? {
                category: 'Wallet',
                primary_color: 'Brown',
                secondary_color: 'None',
                shape: 'Slim rectangular cardholder',
                brand: 'Unknown',
                visible_features: ['Distressed espresso leather', 'Visible stitched card slots'],
                confidence: 90,
                analyzedBy: 'demo',
              }
            : {
                category: 'Other',
                primary_color: 'Dark Slate',
                secondary_color: 'None',
                shape: 'Compact',
                brand: 'Unknown',
                visible_features: ['Surface wear marks', 'Standard campus carry item'],
                confidence: 84,
                analyzedBy: 'demo',
              };

    return {
      fingerprint,
      suggestedDescription: `${fingerprint.primary_color} ${fingerprint.category.toLowerCase()} with ${fingerprint.visible_features.join(', ').toLowerCase()}.`,
      mode: 'demo',
      model: 'deterministic-demo-vision-v1',
    };
  }

  const cleanBase64 = params.imageBase64.replace(/^data:image\/\w+;base64,/, '');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType!,
              data: cleanBase64,
            },
          },
          {
            text:
              'Analyze this lost-or-found item image carefully. Extract ONLY details visibly observable in the image—never invent unseen brands, serial numbers, or hidden contents. Return structured JSON with category, primary_color, secondary_color, shape, brand (use "Unknown" if unreadable), visible_features (concise list of 2-6 observable traits), and a concise suggested_description.',
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            primary_color: { type: Type.STRING },
            secondary_color: { type: Type.STRING },
            shape: { type: Type.STRING },
            brand: { type: Type.STRING },
            visible_features: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            suggested_description: { type: Type.STRING },
          },
          required: [
            'category',
            'primary_color',
            'secondary_color',
            'shape',
            'brand',
            'visible_features',
            'suggested_description',
          ],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    category?: string;
    primary_color?: string;
    secondary_color?: string;
    shape?: string;
    brand?: string;
    visible_features?: string[];
    suggested_description?: string;
  };

  return {
    fingerprint: {
      category: parsed.category || 'Other',
      primary_color: parsed.primary_color || 'Unknown',
      secondary_color: parsed.secondary_color || 'None',
      shape: parsed.shape || 'Standard',
      brand: parsed.brand || 'Unknown',
      visible_features: Array.isArray(parsed.visible_features) ? parsed.visible_features.slice(0, 6) : [],
      confidence: 95,
      analyzedBy: 'gemini',
    },
    suggestedDescription: parsed.suggested_description || 'Item analyzed via Gemini Vision.',
    mode: 'gemini',
    model: 'gemini-4-hydrogen',
  };
}

export async function compareDescriptionsWithGemini(
  lost: LostItem,
  found: FoundItem,
  forceDemo?: boolean
): Promise<{
  semanticScore: number;
  matchingAttributes: string[];
  summary: string;
  mode: 'gemini' | 'demo';
}> {
  const ai = forceDemo ? null : getGeminiClient();
  if (!ai) {
    const sim = computeTokenSimilarity(
      `${lost.itemName} ${lost.brand} ${lost.primaryColor} ${lost.description}`,
      `${found.itemName} ${found.brand} ${found.primaryColor} ${found.description}`
    );
    return {
      semanticScore: sim.score,
      matchingAttributes: sim.sharedKeywords.slice(0, 5),
      summary:
        sim.sharedKeywords.length > 0
          ? `Detected overlapping characteristics: ${sim.sharedKeywords.slice(0, 5).join(', ')}.`
          : 'Limited direct lexical overlap; relying on category and color cues.',
      mode: 'demo',
    };
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Compare these two campus lost-and-found reports semantically (accounting for synonyms like rucksack/backpack or crimson/red). Do not assume private hidden details.\n\nLOST ITEM:\nName: ${lost.itemName}\nCategory: ${lost.category}\nBrand: ${lost.brand}\nColors: ${lost.primaryColor}, ${lost.secondaryColor ?? 'None'}\nDescription: ${lost.description}\n\nFOUND ITEM:\nName: ${found.itemName}\nCategory: ${found.category}\nBrand: ${found.brand}\nColors: ${found.primaryColor}, ${found.secondaryColor ?? 'None'}\nDescription: ${found.description}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            semanticScore: { type: Type.INTEGER },
            matchingAttributes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            summary: { type: Type.STRING },
          },
          required: ['semanticScore', 'matchingAttributes', 'summary'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    semanticScore?: number;
    matchingAttributes?: string[];
    summary?: string;
  };

  return {
    semanticScore: Math.max(0, Math.min(100, Number(parsed.semanticScore ?? 50))),
    matchingAttributes: Array.isArray(parsed.matchingAttributes) ? parsed.matchingAttributes.slice(0, 6) : [],
    summary: parsed.summary || 'Semantic comparison completed.',
    mode: 'gemini',
  };
}

export async function generateOwnershipQuestionsWithGemini(params: {
  lostItem: LostItem;
  foundItem: FoundItem;
  privateClues: string;
  forceDemo?: boolean;
}): Promise<{
  questions: string[];
  mode: 'gemini' | 'demo';
}> {
  const ai = params.forceDemo ? null : getGeminiClient();
  if (!ai) {
    return {
      questions: [
        `What specific non-public item, sticker, or contents were inside or attached to your ${params.lostItem.itemName}?`,
        `Where exactly inside or near ${params.lostItem.location} was the item placed before it went missing?`,
        `Describe any subtle wear mark, engraving, keychain, or secondary pocket item only the owner would know.`,
      ],
      mode: 'demo',
    };
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `You are the TRACE AI Verification Agent. Generate exactly 3 concise, private ownership verification questions to confirm whether the claimant truly owns this ${params.lostItem.itemName} (${params.lostItem.category}).\n\nCRITICAL SECURITY RULE: NEVER reveal or hint at the secret answers or private clues inside the questions themselves.\n\nPublic item info: ${params.lostItem.primaryColor} ${params.lostItem.itemName}, reported near ${params.lostItem.location}.\nPrivate owner/finder reference clues (CONFIDENTIAL - DO NOT REVEAL): ${params.privateClues || params.lostItem.distinctiveFeatures || 'None specified'}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['questions'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as { questions?: string[] };
  const qs = Array.isArray(parsed.questions) && parsed.questions.length > 0
    ? parsed.questions.slice(0, 3)
    : [
        `Describe unique contents or hidden markings on your ${params.lostItem.itemName}.`,
        `Specify the exact spot near ${params.lostItem.location} where you last had it.`,
        `Identify any accessory, tag, or protective sleeve paired with it.`,
      ];

  return { questions: qs, mode: 'gemini' };
}

export async function evaluateClaimantAnswersWithGemini(params: {
  questions: string[];
  answers: string[];
  privateClues: string;
  lostItem: LostItem;
  forceDemo?: boolean;
}): Promise<{
  score: number;
  decision: 'approved_candidate' | 'escalated' | 'insufficient';
  summary: string;
  mode: 'gemini' | 'demo';
}> {
  const ai = params.forceDemo ? null : getGeminiClient();
  const combinedAnswers = params.answers.join(' ').trim();
  const referenceText = `${params.privateClues} ${params.lostItem.distinctiveFeatures ?? ''} ${params.lostItem.description} ${params.lostItem.location}`;

  if (!ai) {
    if (combinedAnswers.length < 12) {
      return {
        score: 22,
        decision: 'insufficient',
        summary: 'Claimant answers are too brief to verify private ownership details. Escalated for manual review.',
        mode: 'demo',
      };
    }
    const sim = computeTokenSimilarity(combinedAnswers, referenceText);
    const calibrated = Math.min(96, Math.max(35, sim.score + 24));
    const decision =
      calibrated >= 72 ? 'approved_candidate' : calibrated >= 48 ? 'escalated' : 'insufficient';
    return {
      score: calibrated,
      decision,
      summary:
        decision === 'approved_candidate'
          ? `Claimant provided strong matching private identifiers (${sim.sharedKeywords.slice(0, 4).join(', ') || 'consistent details'}). Ready for administrator sign-off.`
          : 'Partial alignment with private item records. Flagged for administrator verification review.',
      mode: 'demo',
    };
  }

  const qaPairs = params.questions
    .map((q, idx) => `Q${idx + 1}: ${q}\nClaimant Answer: ${params.answers[idx] ?? '(no answer)'}`)
    .join('\n\n');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `You are the TRACE AI Verification Agent. Evaluate how accurately the claimant's answers match the confidential reference clues for "${params.lostItem.itemName}".\n\nCONFIDENTIAL REFERENCE CLUES:\n${referenceText}\n\nCLAIMANT SUBMISSION:\n${qaPairs}\n\nReturn score (0-100), decision ("approved_candidate" if >=75, "escalated" if 45-74, "insufficient" if <45), and a concise evaluation summary without leaking confidential clues verbatim if rejected.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.INTEGER },
            decision: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: ['score', 'decision', 'summary'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    score?: number;
    decision?: string;
    summary?: string;
  };
  const score = Math.max(0, Math.min(100, Number(parsed.score ?? 50)));
  const decision =
    parsed.decision === 'approved_candidate' || parsed.decision === 'escalated' || parsed.decision === 'insufficient'
      ? parsed.decision
      : score >= 75
        ? 'approved_candidate'
        : score >= 45
          ? 'escalated'
          : 'insufficient';

  return {
    score,
    decision,
    summary: parsed.summary || 'Verification answers evaluated.',
    mode: 'gemini',
  };
}
