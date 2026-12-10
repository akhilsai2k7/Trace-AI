import { calculateLocationCompatibility } from '../data/campusLocations';
import type {
  FoundItem,
  LostItem,
  MatchConfidence,
  MatchScoreBreakdown,
  VisualFingerprint,
} from '../types/trace';

export const MATCHING_WEIGHTS = {
  image: 0.35,
  description: 0.25,
  location: 0.2,
  time: 0.1,
  category: 0.1,
} as const;

const SYNONYM_MAP: Record<string, string> = {
  rucksack: 'backpack',
  knapsack: 'backpack',
  bag: 'backpack',
  pack: 'backpack',
  daypack: 'backpack',
  airpods: 'earbuds',
  headphones: 'earbuds',
  earphones: 'earbuds',
  crimson: 'red',
  scarlet: 'red',
  ruby: 'red',
  navy: 'blue',
  cobalt: 'blue',
  azure: 'blue',
  flask: 'bottle',
  hydroflask: 'bottle',
  thermos: 'bottle',
  tumbler: 'bottle',
  cardholder: 'wallet',
  billfold: 'wallet',
  purse: 'wallet',
  macbook: 'laptop',
  notebook: 'laptop',
  zip: 'zipper',
  pull: 'zipper',
  strap: 'lanyard',
  loop: 'lanyard',
  espresso: 'brown',
  mahogany: 'brown',
  charcoal: 'black',
  ebony: 'black',
  pockets: 'pocket',
  compartments: 'pocket',
  straps: 'strap',
  zippers: 'zipper',
  tab: 'zipper',
};

const RELATED_CATEGORIES: Record<string, string[]> = {
  Electronics: ['Audio', 'Notebook'],
  Audio: ['Electronics'],
  Wallet: ['ID Card'],
  'ID Card': ['Wallet'],
  Backpack: ['Notebook'],
};

export function normalizeTokens(text: string): string[] {
  const stopWords = new Set([
    'the',
    'and',
    'with',
    'near',
    'from',
    'this',
    'that',
    'have',
    'been',
    'lost',
    'found',
    'left',
    'item',
    'very',
    'some',
    'about',
    'inside',
    'beside',
    'outside',
    'unknown',
    'none',
  ]);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w))
    .map((w) => SYNONYM_MAP[w] ?? w);
}

export function computeTokenSimilarity(textA: string, textB: string): {
  score: number;
  sharedKeywords: string[];
} {
  const tokensA = Array.from(new Set(normalizeTokens(textA)));
  const tokensB = Array.from(new Set(normalizeTokens(textB)));
  if (tokensA.length === 0 || tokensB.length === 0) {
    return { score: 0, sharedKeywords: [] };
  }
  const setB = new Set(tokensB);
  const shared = tokensA.filter((t) => setB.has(t));
  const unionSize = new Set([...tokensA, ...tokensB]).size;
  // Blend overlap coefficient + Jaccard so shared physical traits aren't overly penalized by differing surrounding location notes
  const jaccard = shared.length / Math.max(1, unionSize);
  const overlapCoeff = shared.length / Math.max(1, Math.min(tokensA.length, tokensB.length));
  const blended = Math.min(100, Math.round((jaccard * 0.25 + overlapCoeff * 0.75) * 100));
  return { score: blended, sharedKeywords: shared };
}

export function computeVisualFingerprintSimilarity(
  fpA?: VisualFingerprint,
  fpB?: VisualFingerprint,
  fallbackA?: { primaryColor: string; secondaryColor?: string; brand: string; category: string },
  fallbackB?: { primaryColor: string; secondaryColor?: string; brand: string; category: string }
): { score: number; visualMatches: string[] } {
  const visualMatches: string[] = [];
  const pA = (fpA?.primary_color || fallbackA?.primaryColor || '').toLowerCase();
  const pB = (fpB?.primary_color || fallbackB?.primaryColor || '').toLowerCase();
  const sA = (fpA?.secondary_color || fallbackA?.secondaryColor || '').toLowerCase();
  const sB = (fpB?.secondary_color || fallbackB?.secondaryColor || '').toLowerCase();
  const bA = (fpA?.brand || fallbackA?.brand || '').toLowerCase();
  const bB = (fpB?.brand || fallbackB?.brand || '').toLowerCase();
  const cA = (fpA?.category || fallbackA?.category || '').toLowerCase();
  const cB = (fpB?.category || fallbackB?.category || '').toLowerCase();

  let score = 0;

  if (cA && cB && (cA === cB || SYNONYM_MAP[cA] === SYNONYM_MAP[cB])) {
    score += 24;
  }

  if (pA && pB) {
    const normPA = SYNONYM_MAP[pA] ?? pA;
    const normPB = SYNONYM_MAP[pB] ?? pB;
    if (normPA === normPB) {
      score += 30;
      visualMatches.push(`Matching ${pA} primary color`);
    } else if (normPA.includes(normPB) || normPB.includes(normPA)) {
      score += 18;
      visualMatches.push(`Compatible ${pA}/${pB} tone`);
    }
  }

  if (sA && sB && sA !== 'none' && sB !== 'none') {
    const normSA = SYNONYM_MAP[sA] ?? sA;
    const normSB = SYNONYM_MAP[sB] ?? sB;
    if (normSA === normSB) {
      score += 20;
      visualMatches.push(`Matching ${sA} secondary accent`);
    }
  }

  if (bA && bB && bA !== 'unknown' && bB !== 'unknown') {
    if (bA === bB || bA.includes(bB) || bB.includes(bA)) {
      score += 14;
      visualMatches.push(`Same brand (${fpA?.brand || fallbackA?.brand})`);
    }
  } else if (bA === 'unknown' || bB === 'unknown' || !bA || !bB) {
    score += 6;
  }

  const featA = (fpA?.visible_features ?? []).join(' ');
  const featB = (fpB?.visible_features ?? []).join(' ');
  if (featA && featB) {
    const { score: featScore, sharedKeywords } = computeTokenSimilarity(featA, featB);
    score += Math.round(featScore * 0.28);
    if (sharedKeywords.length > 0) {
      visualMatches.push(`Shared visual traits: ${sharedKeywords.slice(0, 3).join(', ')}`);
    }
  }

  if (fpA?.shape && fpB?.shape && fpA.shape.toLowerCase() === fpB.shape.toLowerCase()) {
    score += 8;
  }

  return { score: Math.min(100, Math.max(0, score)), visualMatches };
}

export function computeTimeCompatibility(
  lostDate: string,
  lostTime: string,
  foundDate: string,
  foundTime: string
): { score: number; reason: string } {
  const lostStr = `${lostDate}T${lostTime || '12:00'}`;
  const foundStr = `${foundDate}T${foundTime || '12:00'}`;
  const lostMs = Date.parse(lostStr);
  const foundMs = Date.parse(foundStr);

  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return { score: 60, reason: 'Dates are partially specified.' };
  }

  const diffHours = (foundMs - lostMs) / (1000 * 60 * 60);

  if (diffHours < -6) {
    return {
      score: 15,
      reason: 'Found timestamp precedes reported loss by more than 6 hours.',
    };
  }
  if (diffHours >= -6 && diffHours <= 6) {
    return {
      score: 96,
      reason: 'Found within hours of the reported loss window.',
    };
  }
  if (diffHours <= 24) {
    return {
      score: 90,
      reason: 'Found on the same day within 24 hours.',
    };
  }
  if (diffHours <= 72) {
    return {
      score: 72,
      reason: `Found ${Math.round(diffHours)} hours after loss.`,
    };
  }
  if (diffHours <= 168) {
    return {
      score: 50,
      reason: 'Found within the same week.',
    };
  }
  return {
    score: 30,
    reason: 'More than 7 days elapsed between loss and recovery.',
  };
}

export function computeCategoryCompatibility(catA: string, catB: string): number {
  const a = catA.trim();
  const b = catB.trim();
  if (!a || !b) return 0;
  if (a.toLowerCase() === b.toLowerCase()) return 100;
  if (RELATED_CATEGORIES[a]?.includes(b) || RELATED_CATEGORIES[b]?.includes(a)) {
    return 55;
  }
  return 0;
}

export function getConfidenceTier(score: number): {
  level: MatchConfidence;
  label: string;
} {
  if (score >= 85) return { level: 'strong', label: 'Strong potential match' };
  if (score >= 65) return { level: 'possible', label: 'Possible match' };
  if (score >= 40) return { level: 'weak', label: 'Weak match' };
  return { level: 'low', label: 'Low relevance' };
}

export function scoreLostFoundPair(lost: LostItem, found: FoundItem): MatchScoreBreakdown {
  const visual = computeVisualFingerprintSimilarity(
    lost.visualFingerprint,
    found.visualFingerprint,
    {
      primaryColor: lost.primaryColor,
      secondaryColor: lost.secondaryColor,
      brand: lost.brand,
      category: lost.category,
    },
    {
      primaryColor: found.primaryColor,
      secondaryColor: found.secondaryColor,
      brand: found.brand,
      category: found.category,
    }
  );

  const descA = `${lost.itemName} ${lost.brand} ${lost.primaryColor} ${lost.secondaryColor ?? ''} ${lost.description}`;
  const descB = `${found.itemName} ${found.brand} ${found.primaryColor} ${found.secondaryColor ?? ''} ${found.description}`;
  const description = computeTokenSimilarity(descA, descB);

  const location = calculateLocationCompatibility(lost.location, found.location);
  const time = computeTimeCompatibility(lost.lostDate, lost.lostTime, found.foundDate, found.foundTime);
  const categoryScore = computeCategoryCompatibility(lost.category, found.category);

  const overallScore = Math.round(
    visual.score * MATCHING_WEIGHTS.image +
      description.score * MATCHING_WEIGHTS.description +
      location.score * MATCHING_WEIGHTS.location +
      time.score * MATCHING_WEIGHTS.time +
      categoryScore * MATCHING_WEIGHTS.category
  );

  const { level, label } = getConfidenceTier(overallScore);

  const reasons: string[] = [];
  for (const r of visual.visualMatches) reasons.push(r);
  if (description.sharedKeywords.length > 0) {
    reasons.push(`Matching attributes: ${description.sharedKeywords.slice(0, 4).join(', ')}`);
  }
  reasons.push(location.reason);
  reasons.push(time.reason);
  if (categoryScore === 100) {
    reasons.push(`Exact category alignment (${lost.category})`);
  }

  const explanation = `${label} (${overallScore}%): ${reasons.slice(0, 3).join(' ')}`;

  return {
    overallScore,
    imageScore: visual.score,
    descriptionScore: description.score,
    locationScore: location.score,
    timeScore: time.score,
    categoryScore,
    confidenceLevel: level,
    confidenceLabel: label,
    explanation,
    matchingReasons: reasons.slice(0, 6),
  };
}

export function detectDuplicateReport(
  candidate: { itemName: string; category: string; primaryColor: string; location: string; description: string },
  existingItems: Array<{ id: string; itemName: string; category: string; primaryColor: string; location: string; description: string }>
): { isDuplicate: boolean; duplicateOfId?: string; similarity: number } {
  let highestSim = 0;
  let dupId: string | undefined;

  for (const item of existingItems) {
    const catSame = item.category.toLowerCase() === candidate.category.toLowerCase();
    const colorSame = item.primaryColor.toLowerCase() === candidate.primaryColor.toLowerCase();
    const locSame = item.location.toLowerCase() === candidate.location.toLowerCase();
    const textSim = computeTokenSimilarity(
      `${candidate.itemName} ${candidate.description}`,
      `${item.itemName} ${item.description}`
    ).score;

    const combined =
      (catSame ? 20 : 0) + (colorSame ? 15 : 0) + (locSame ? 20 : 0) + Math.round(textSim * 0.45);

    if (combined > highestSim) {
      highestSim = combined;
      dupId = item.id;
    }
  }

  return {
    isDuplicate: highestSim >= 82,
    duplicateOfId: highestSim >= 82 ? dupId : undefined,
    similarity: highestSim,
  };
}

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export function validateImageUpload(file: { type: string; size: number; name?: string }): {
  valid: boolean;
  error?: string;
} {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return {
      valid: false,
      error: `Unsupported file type "${file.type || 'unknown'}". Allowed formats: JPEG, PNG, WebP.`,
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'Image file appears to be empty.' };
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size ${(file.size / (1024 * 1024)).toFixed(2)} MB exceeds the 5.0 MB security limit.`,
    };
  }
  return { valid: true };
}
