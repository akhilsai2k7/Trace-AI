import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  ShieldQuestion,
} from 'lucide-react';
import type {
  FoundItem,
  LostItem,
  MatchRecord,
  RecoveryRecord,
  VerificationRecord,
} from '../types/trace';
import { EvidenceImage } from './EvidenceImage';

interface MatchAndVerifyViewProps {
  matches: MatchRecord[];
  lostItems: LostItem[];
  foundItems: FoundItem[];
  verifications: VerificationRecord[];
  recoveries: RecoveryRecord[];
  selectedMatchId?: string;
  authToken?: string | null;
  forceDemoMode: boolean;
  onStartVerification: (verification: VerificationRecord) => Promise<void>;
  onSubmitVerificationAnswers: (
    verificationId: string,
    answers: string[],
    evaluation: { score: number; decision: string; summary: string }
  ) => Promise<void>;
}

export function MatchAndVerifyView({
  matches,
  lostItems,
  foundItems,
  verifications,
  recoveries,
  selectedMatchId,
  authToken,
  forceDemoMode,
  onStartVerification,
  onSubmitVerificationAnswers,
}: MatchAndVerifyViewProps) {
  const [activeMatchId, setActiveMatchId] = useState<string>(
    selectedMatchId || matches[0]?.id || ''
  );
  const [answers, setAnswers] = useState<string[]>(['', '', '']);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [submittingAnswers, setSubmittingAnswers] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeMatch = useMemo(
    () => matches.find((m) => m.id === activeMatchId) || matches[0],
    [matches, activeMatchId]
  );

  const lostItem = activeMatch
    ? lostItems.find((l) => l.id === activeMatch.lostItemId)
    : undefined;
  const foundItem = activeMatch
    ? foundItems.find((f) => f.id === activeMatch.foundItemId)
    : undefined;
  const activeVerification = activeMatch
    ? verifications.find((v) => v.matchId === activeMatch.id)
    : undefined;
  const activeRecovery = activeMatch
    ? recoveries.find((r) => r.matchId === activeMatch.id)
    : undefined;

  async function handleGenerateChallenge() {
    if (!activeMatch || !lostItem || !foundItem) return;
    setLoadingQuestions(true);
    setFeedback(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/verify/questions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          lostItem,
          foundItem,
          privateClues: lostItem.distinctiveFeatures || foundItem.distinctiveCharacteristics || '',
          forceDemo: forceDemoMode,
        }),
      });
      const data = (await res.json()) as { questions?: string[]; error?: string };
      if (!res.ok || !data.questions) {
        throw new Error(data.error || 'Could not generate verification questions.');
      }

      const nowIso = new Date().toISOString();
      const newVer: VerificationRecord = {
        id: `ver-${activeMatch.id}`,
        matchId: activeMatch.id,
        lostItemId: lostItem.id,
        foundItemId: foundItem.id,
        claimantId: lostItem.ownerId,
        questions: data.questions.slice(0, 3),
        attempts: 0,
        maxAttempts: 3,
        status: 'pending_answers',
        isDemo: activeMatch.isDemo,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await onStartVerification(newVer);
      setAnswers(new Array(newVer.questions.length).fill(''));
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to start verification.',
      });
    } finally {
      setLoadingQuestions(false);
    }
  }

  async function handleEvaluateAnswers(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVerification || !lostItem) return;
    if (activeVerification.attempts >= activeVerification.maxAttempts) {
      setFeedback({
        type: 'err',
        text: 'Maximum verification attempts reached. Case escalated to Campus Administrator.',
      });
      return;
    }

    const cleaned = activeVerification.questions.map((_, i) => (answers[i] || '').trim());
    if (cleaned.some((a) => a.length < 2)) {
      setFeedback({
        type: 'err',
        text: 'Please provide an answer to every private ownership question.',
      });
      return;
    }

    setSubmittingAnswers(true);
    setFeedback(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/verify/evaluate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          questions: activeVerification.questions,
          answers: cleaned,
          privateClues:
            lostItem.distinctiveFeatures || foundItem?.distinctiveCharacteristics || '',
          lostItem,
          forceDemo: forceDemoMode,
        }),
      });
      const data = (await res.json()) as {
        score: number;
        decision: string;
        summary: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Answer evaluation failed.');
      }

      await onSubmitVerificationAnswers(activeVerification.id, cleaned, {
        score: data.score,
        decision: data.decision,
        summary: data.summary,
      });

      setFeedback({
        type: 'ok',
        text: `Answers evaluated (${data.score}% confidence). Submitted for administrator approval in the Admin Console.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Evaluation failed.',
      });
    } finally {
      setSubmittingAnswers(false);
    }
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-slate-800 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Smart Match Investigation &amp; Ownership Verification
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Transparent multi-agent scoring paired with private verification challenges. A high match score never automatically proves ownership.
          </p>
        </div>
        <div className="text-xs font-mono text-slate-400">
          Weights: 35% Image · 25% Desc · 20% Loc · 10% Time · 10% Category
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Match Candidate List */}
        <div className="lg:col-span-4 space-y-3">
          <h2 className="text-xs font-semibold text-slate-400 tracking-wide">
            Candidate Matches ({matches.length})
          </h2>
          {matches.map((m) => {
            const lost = lostItems.find((l) => l.id === m.lostItemId);
            const selected = m.id === activeMatch?.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setActiveMatchId(m.id);
                  setFeedback(null);
                }}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#111B33] border-cyan-500/70'
                    : 'bg-[#0C1428] border-slate-800/90 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-cyan-400 font-semibold">{m.overallScore}% match</span>
                  <span className="text-slate-400 capitalize">{m.status.replace('_', ' ')}</span>
                </div>
                <p className="text-sm font-semibold text-white mt-1 truncate">
                  {lost?.itemName ?? m.lostItemId}
                </p>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {m.confidenceLabel}
                  {m.isDemo ? ' · Demo Data' : ''}
                </p>
              </button>
            );
          })}
        </div>

        {/* Right: Detailed Match Breakdown & Private Verification */}
        {activeMatch && lostItem && foundItem ? (
          <div className="lg:col-span-8 space-y-6">
            {/* Side-by-Side Comparison Card */}
            <div className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-cyan-400">
                    POTENTIAL MATCH DETECTED · {activeMatch.confidenceLabel}
                  </p>
                  <h2 className="text-xl font-bold text-white mt-1">
                    {lostItem.itemName} —{' '}
                    <span className="font-mono tabular-nums text-cyan-400">
                      {activeMatch.overallScore}% match
                    </span>
                  </h2>
                </div>
                <div className="text-xs font-mono text-slate-400 capitalize">
                  Status: <span className="text-white">{activeMatch.status.replace('_', ' ')}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-400">
                    Lost Report · {lostItem.location}
                  </p>
                  <EvidenceImage
                    src={lostItem.imageUrl}
                    alt={`Lost ${lostItem.itemName}`}
                    category={lostItem.category}
                    className="w-full aspect-[4/3] rounded-lg border border-slate-800"
                  />
                  <p className="text-xs text-slate-300 leading-relaxed">{lostItem.description}</p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-400">
                    Found Submission · {foundItem.location}
                  </p>
                  <EvidenceImage
                    src={foundItem.imageUrl}
                    alt={`Found ${foundItem.itemName}`}
                    category={foundItem.category}
                    className="w-full aspect-[4/3] rounded-lg border border-slate-800"
                  />
                  <p className="text-xs text-slate-300 leading-relaxed">{foundItem.description}</p>
                </div>
              </div>

              {/* 5 Component Score Bars */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-800/80">
                {[
                  { label: 'Image (35%)', score: activeMatch.imageScore },
                  { label: 'Description (25%)', score: activeMatch.descriptionScore },
                  { label: 'Location (20%)', score: activeMatch.locationScore },
                  { label: 'Time (10%)', score: activeMatch.timeScore },
                  { label: 'Category (10%)', score: activeMatch.categoryScore },
                ].map((metric) => (
                  <div key={metric.label} className="p-3 rounded-lg bg-[#060B18] border border-slate-800">
                    <p className="text-[11px] text-slate-400">{metric.label}</p>
                    <p className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                      {metric.score}%
                    </p>
                  </div>
                ))}
              </div>

              {/* Explanation & Reasons */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-300">Match Explanation</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{activeMatch.explanation}</p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {activeMatch.matchingReasons.map((reason, idx) => (
                    <li
                      key={idx}
                      className="text-xs text-slate-300 flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Ownership Verification Card */}
            <div className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-base font-semibold text-white">
                    Private Ownership Verification
                  </h3>
                </div>
                {activeVerification && (
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    Attempts: {activeVerification.attempts}/{activeVerification.maxAttempts} ·{' '}
                    <span className="text-cyan-400 capitalize">
                      {activeVerification.status.replace('_', ' ')}
                    </span>
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-400">
                Private identifying clues and contact records remain hidden from claimants. Answers are evaluated by the Verification Agent and escalated to an administrator for final release.
              </p>

              {feedback && (
                <div
                  role="status"
                  className={`p-3 rounded-lg text-xs border flex items-start gap-2 ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{feedback.text}</span>
                </div>
              )}

              {activeRecovery ? (
                <div className="p-4 rounded-lg bg-emerald-950/30 border border-emerald-500/40 space-y-1">
                  <p className="text-xs font-mono text-emerald-400">
                    RECOVERY AUTHORIZED · REF {activeRecovery.referenceCode}
                  </p>
                  <p className="text-sm font-medium text-white">
                    {activeRecovery.status === 'collected'
                      ? 'Item has been collected and signed off.'
                      : `Ready for collection at ${activeRecovery.pickupLocation}.`}
                  </p>
                </div>
              ) : !activeVerification ? (
                <button
                  type="button"
                  disabled={loadingQuestions}
                  onClick={() => void handleGenerateChallenge()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white rounded-lg transition-colors cursor-pointer"
                >
                  <ShieldQuestion className="w-4 h-4" />
                  {loadingQuestions
                    ? 'Generating Private Ownership Questions...'
                    : 'Start Ownership Verification Challenge'}
                </button>
              ) : activeVerification.status === 'approved' ? (
                <div className="p-4 rounded-lg bg-emerald-950/30 border border-emerald-500/40 flex items-center gap-3 text-sm text-emerald-200">
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>
                    Ownership verified and approved by administrator ({activeVerification.evaluationScore ?? 95}% confidence).
                  </span>
                </div>
              ) : (
                <form onSubmit={handleEvaluateAnswers} className="space-y-4">
                  {activeVerification.questions.map((q, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-200">
                        Question {idx + 1}: {q}
                      </label>
                      <input
                        type="text"
                        required
                        value={answers[idx] || ''}
                        onChange={(e) => {
                          const next = [...answers];
                          next[idx] = e.target.value;
                          setAnswers(next);
                        }}
                        placeholder="Enter specific private details known only to the owner..."
                        className="w-full px-3.5 py-2 text-xs bg-[#060B18] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  ))}

                  {activeVerification.evaluationSummary && (
                    <div className="p-3 rounded-lg bg-[#060B18] border border-slate-800 text-xs text-slate-300">
                      <span className="font-semibold text-cyan-400">Latest Evaluation: </span>
                      {activeVerification.evaluationSummary}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      submittingAnswers ||
                      activeVerification.attempts >= activeVerification.maxAttempts
                    }
                    className="px-5 py-2.5 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 rounded-lg transition-colors cursor-pointer"
                  >
                    {submittingAnswers
                      ? 'Evaluating Answers...'
                      : activeVerification.attempts >= activeVerification.maxAttempts
                        ? 'Attempt Limit Reached (Escalated)'
                        : 'Submit Verification Answers'}
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          <div className="lg:col-span-8 p-10 rounded-xl bg-[#0C1428] border border-slate-800 text-center text-sm text-slate-400">
            No match selected. Run the 7-Agent Investigation Center to identify matches.
          </div>
        )}
      </div>
    </div>
  );
}
