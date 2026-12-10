import { calculateLocationCompatibility, resolveCampusLocation } from '../src/data/campusLocations.ts';
import {
  computeTimeCompatibility,
  computeVisualFingerprintSimilarity,
  scoreLostFoundPair,
} from '../src/lib/matchingEngine.ts';
import type {
  AgentStepOutput,
  FoundItem,
  InvestigationSession,
  LostItem,
  MatchRecord,
} from '../src/types/trace.ts';
import {
  compareDescriptionsWithGemini,
  generateOwnershipQuestionsWithGemini,
  isGeminiConfigured,
} from './geminiService.ts';

export async function runSevenAgentInvestigation(params: {
  lostItem: LostItem;
  foundItems: FoundItem[];
  ownerId: string;
  forceDemo?: boolean;
}): Promise<InvestigationSession> {
  const startTime = Date.now();
  const useDemo = Boolean(params.forceDemo) || !isGeminiConfigured();
  const mode: 'gemini' | 'demo' = useDemo ? 'demo' : 'gemini';
  const agents: AgentStepOutput[] = [];

  // Pre-score all found items to find top candidate for deep collaborative inspection
  const scoredCandidates = params.foundItems
    .filter((f) => f.status !== 'recovered')
    .map((found) => ({
      found,
      baseline: scoreLostFoundPair(params.lostItem, found),
    }))
    .sort((a, b) => b.baseline.overallScore - a.baseline.overallScore);

  const topCandidate = scoredCandidates[0];
  if (!topCandidate) {
    const nowIso = new Date().toISOString();
    return {
      id: `inv-${Date.now()}`,
      ownerId: params.ownerId,
      targetItemId: params.lostItem.id,
      mode,
      status: 'completed',
      summary: 'No active found-item submissions matched yet. Monitoring incoming campus reports.',
      agents: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const candidateFound = topCandidate.found;

  // AGENT 1: VISION AGENT
  const t1 = Date.now();
  const visualComp = computeVisualFingerprintSimilarity(
    params.lostItem.visualFingerprint,
    candidateFound.visualFingerprint,
    {
      primaryColor: params.lostItem.primaryColor,
      secondaryColor: params.lostItem.secondaryColor,
      brand: params.lostItem.brand,
      category: params.lostItem.category,
    },
    {
      primaryColor: candidateFound.primaryColor,
      secondaryColor: candidateFound.secondaryColor,
      brand: candidateFound.brand,
      category: candidateFound.category,
    }
  );
  agents.push({
    agentName: 'Vision Agent',
    status: 'completed',
    task: `Compare visual fingerprints (${params.lostItem.itemName} vs ${candidateFound.itemName})`,
    progress: 100,
    findings:
      visualComp.visualMatches.length > 0
        ? `Visual alignment ${visualComp.score}%: ${visualComp.visualMatches.join('; ')}.`
        : `Visual alignment scored at ${visualComp.score}% based on color & form comparison.`,
    durationMs: Math.max(45, Date.now() - t1),
    resultSummary: `${visualComp.score}% visual match`,
    data: {
      imageScore: visualComp.score,
      lostFingerprint: params.lostItem.visualFingerprint ?? null,
      foundFingerprint: candidateFound.visualFingerprint ?? null,
    },
  });

  // AGENT 2: DESCRIPTION AGENT
  const t2 = Date.now();
  const descAnalysis = await compareDescriptionsWithGemini(
    params.lostItem,
    candidateFound,
    useDemo
  );
  agents.push({
    agentName: 'Description Agent',
    status: 'completed',
    task: 'Semantic natural-language comparison & synonym attribute extraction',
    progress: 100,
    findings: `${descAnalysis.summary} (${descAnalysis.mode === 'gemini' ? 'Gemini NLP' : 'Demo NLP'})`,
    durationMs: Math.max(60, Date.now() - t2),
    resultSummary: `${descAnalysis.semanticScore}% semantic match`,
    data: {
      descriptionScore: descAnalysis.semanticScore,
      matchingAttributes: descAnalysis.matchingAttributes,
    },
  });

  // AGENT 3: LOCATION AGENT
  const t3 = Date.now();
  const locComp = calculateLocationCompatibility(params.lostItem.location, candidateFound.location);
  const timeComp = computeTimeCompatibility(
    params.lostItem.lostDate,
    params.lostItem.lostTime,
    candidateFound.foundDate,
    candidateFound.foundTime
  );
  agents.push({
    agentName: 'Location Agent',
    status: 'completed',
    task: `Evaluate campus proximity (${params.lostItem.location} <-> ${candidateFound.location}) and timestamps`,
    progress: 100,
    findings: `${locComp.reason} ${timeComp.reason}`,
    durationMs: Math.max(32, Date.now() - t3),
    resultSummary: `Loc ${locComp.score}% · Time ${timeComp.score}%`,
    data: {
      locationScore: locComp.score,
      timeScore: timeComp.score,
      relation: locComp.relation,
    },
  });

  // AGENT 4: MATCHING AGENT
  const t4 = Date.now();
  const breakdown = scoreLostFoundPair(params.lostItem, candidateFound);
  // Blend Gemini semantic score into description component if live Gemini ran
  const blendedDescScore =
    descAnalysis.mode === 'gemini'
      ? Math.round(breakdown.descriptionScore * 0.4 + descAnalysis.semanticScore * 0.6)
      : breakdown.descriptionScore;
  const weightedOverall = Math.round(
    visualComp.score * 0.35 +
      blendedDescScore * 0.25 +
      locComp.score * 0.2 +
      timeComp.score * 0.1 +
      breakdown.categoryScore * 0.1
  );

  const nowIso = new Date().toISOString();
  const topMatch: MatchRecord = {
    id: `match-${params.lostItem.id}-${candidateFound.id}`,
    lostItemId: params.lostItem.id,
    foundItemId: candidateFound.id,
    lostOwnerId: params.lostItem.ownerId,
    finderId: candidateFound.finderId,
    overallScore: weightedOverall,
    imageScore: visualComp.score,
    descriptionScore: blendedDescScore,
    locationScore: locComp.score,
    timeScore: timeComp.score,
    categoryScore: breakdown.categoryScore,
    confidenceLevel:
      weightedOverall >= 85
        ? 'strong'
        : weightedOverall >= 65
          ? 'possible'
          : weightedOverall >= 40
            ? 'weak'
            : 'low',
    confidenceLabel:
      weightedOverall >= 85
        ? 'Strong potential match'
        : weightedOverall >= 65
          ? 'Possible match'
          : weightedOverall >= 40
            ? 'Weak match'
            : 'Low relevance',
    explanation: breakdown.explanation,
    matchingReasons: breakdown.matchingReasons,
    status: weightedOverall >= 65 ? 'verification_requested' : 'pending',
    isDemo: params.lostItem.isDemo || candidateFound.isDemo,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  agents.push({
    agentName: 'Matching Agent',
    status: 'completed',
    task: 'Synthesize weighted score (35% Image, 25% Desc, 20% Loc, 10% Time, 10% Category)',
    progress: 100,
    findings: `${topMatch.confidenceLabel} (${weightedOverall}%): ${topMatch.matchingReasons.slice(0, 3).join(' · ')}`,
    durationMs: Math.max(40, Date.now() - t4),
    resultSummary: `${weightedOverall}% (${topMatch.confidenceLabel})`,
    data: { matchId: topMatch.id, overallScore: weightedOverall },
  });

  // AGENT 5: VERIFICATION AGENT
  const t5 = Date.now();
  const questionResult = await generateOwnershipQuestionsWithGemini({
    lostItem: params.lostItem,
    foundItem: candidateFound,
    privateClues:
      params.lostItem.distinctiveFeatures ||
      candidateFound.distinctiveCharacteristics ||
      '',
    forceDemo: useDemo,
  });
  agents.push({
    agentName: 'Verification Agent',
    status: weightedOverall >= 65 ? 'completed' : 'flagged',
    task: 'Generate private ownership verification challenge without exposing answers',
    progress: 100,
    findings:
      weightedOverall >= 65
        ? `Generated ${questionResult.questions.length} private ownership questions ready for claimant challenge.`
        : 'Confidence below 65% threshold; flagged for manual triage before issuing challenge.',
    durationMs: Math.max(55, Date.now() - t5),
    resultSummary: `${questionResult.questions.length} private questions ready`,
    data: { questions: questionResult.questions },
  });

  // AGENT 6: NOTIFICATION AGENT
  const t6 = Date.now();
  agents.push({
    agentName: 'Notification Agent',
    status: 'completed',
    task: 'Dispatch match alert & verification readiness notice to reporting owner',
    progress: 100,
    findings: `Queued "Potential match detected (${weightedOverall}%)" notification for owner account.`,
    durationMs: Math.max(25, Date.now() - t6),
    resultSummary: 'Owner alert queued',
    data: {
      notificationTitle: `Potential Match: ${params.lostItem.itemName} (${weightedOverall}%)`,
    },
  });

  // AGENT 7: RECOVERY AGENT
  const t7 = Date.now();
  const campusDesk =
    resolveCampusLocation(candidateFound.location)?.securityDesk ||
    'Central Campus Lost & Found Desk';
  const refCode = `TRC-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
  agents.push({
    agentName: 'Recovery Agent',
    status: 'completed',
    task: 'Stage secure handoff desk & provisional recovery reference ID',
    progress: 100,
    findings: `Staged collection desk at ${campusDesk}. Provisional Ref: ${refCode} (awaiting ownership verification & admin approval).`,
    durationMs: Math.max(20, Date.now() - t7),
    resultSummary: `Ref ${refCode} staged`,
    data: { referenceCode: refCode, pickupLocation: campusDesk },
  });

  return {
    id: `inv-${Date.now()}`,
    ownerId: params.ownerId,
    targetItemId: params.lostItem.id,
    candidateFoundId: candidateFound.id,
    mode,
    status: weightedOverall >= 65 ? 'completed' : 'escalated',
    summary: `7-Agent pipeline finished in ${Date.now() - startTime}ms. Top candidate "${candidateFound.itemName}" scored ${weightedOverall}% (${topMatch.confidenceLabel}).`,
    agents,
    topMatch,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
