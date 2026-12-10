import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  CheckCircle2,
  Cpu,
  Eye,
  FileSearch,
  Loader2,
  MapPin,
  PackageCheck,
  Play,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  AgentName,
  AgentStepOutput,
  FoundItem,
  InvestigationSession,
  LostItem,
} from '../types/trace';
import { EvidenceImage } from './EvidenceImage';

interface InvestigationCenterViewProps {
  lostItems: LostItem[];
  foundItems: FoundItem[];
  initialAgents: AgentStepOutput[];
  authToken?: string | null;
  forceDemoMode: boolean;
  onInvestigationComplete: (session: InvestigationSession) => void;
  onInspectMatch: (matchId: string) => void;
}

const AGENT_ICONS: Record<AgentName, React.ComponentType<{ className?: string }>> = {
  'Vision Agent': Eye,
  'Description Agent': FileSearch,
  'Location Agent': MapPin,
  'Matching Agent': Cpu,
  'Verification Agent': ShieldCheck,
  'Notification Agent': Bell,
  'Recovery Agent': PackageCheck,
};

export function InvestigationCenterView({
  lostItems,
  foundItems,
  initialAgents,
  authToken,
  forceDemoMode,
  onInvestigationComplete,
  onInspectMatch,
}: InvestigationCenterViewProps) {
  const [selectedLostId, setSelectedLostId] = useState<string>(lostItems[0]?.id ?? '');
  const [agents, setAgents] = useState<AgentStepOutput[]>(initialAgents);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [running, setRunning] = useState(false);
  const [session, setSession] = useState<InvestigationSession | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedLost = lostItems.find((i) => i.id === selectedLostId) || lostItems[0];

  async function launchOrchestration() {
    if (!selectedLost) return;
    setRunning(true);
    setErrorMsg('');
    setSession(null);

    const agentNames: AgentName[] = [
      'Vision Agent',
      'Description Agent',
      'Location Agent',
      'Matching Agent',
      'Verification Agent',
      'Notification Agent',
      'Recovery Agent',
    ];

    // Initialize queued state visibly before streaming results
    setAgents(
      agentNames.map((name, i) => ({
        agentName: name,
        status: i === 0 ? 'running' : 'queued',
        task: 'Preparing investigation context...',
        progress: i === 0 ? 35 : 0,
        findings: 'Awaiting upstream agent handoff.',
        durationMs: 0,
        resultSummary: i === 0 ? 'Executing' : 'Queued',
      }))
    );
    setActiveIndex(0);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/investigate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          lostItem: selectedLost,
          foundItems,
          forceDemo: forceDemoMode,
        }),
      });
      const data = (await res.json()) as InvestigationSession & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Investigation failed.');
      }

      // Reveal each completed agent step progressively for clear visual inspection
      for (let i = 0; i < data.agents.length; i++) {
        setActiveIndex(i);
        setAgents((prev) =>
          prev.map((item, idx) => {
            if (idx < i) return data.agents[idx];
            if (idx === i) return data.agents[i];
            if (idx === i + 1) {
              return { ...item, status: 'running', progress: 45, resultSummary: 'Analyzing' };
            }
            return item;
          })
        );
        await new Promise((r) => setTimeout(r, 170));
      }

      setActiveIndex(-1);
      setAgents(data.agents);
      setSession(data);
      onInvestigationComplete(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Investigation execution failed.');
      setActiveIndex(-1);
    } finally {
      setRunning(false);
    }
  }

  const candidateFound = session?.candidateFoundId
    ? foundItems.find((f) => f.id === session.candidateFoundId)
    : foundItems[0];

  return (
    <div className="space-y-8 pb-16">
      {/* Control Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Multi-Agent Investigation Control Center
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Watch all seven specialized AI agents collaborate across vision, semantics, campus proximity, matching, verification, notification, and recovery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedLostId}
            onChange={(e) => setSelectedLostId(e.target.value)}
            aria-label="Select lost item to investigate"
            className="px-3.5 py-2.5 text-xs bg-[#0C1428] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-cyan-500 max-w-xs"
          >
            {lostItems.map((item) => (
              <option key={item.id} value={item.id}>
                {item.itemName} ({item.location})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={running || !selectedLost}
            onClick={() => void launchOrchestration()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Investigating...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Run 7-Agent Investigation
              </>
            )}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-sm flex items-start gap-3"
        >
          <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Selected Target & Result Banner */}
      {selectedLost && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 p-5 rounded-xl bg-[#0C1428] border border-slate-800/90 flex gap-4">
            <EvidenceImage
              src={selectedLost.imageUrl}
              alt={selectedLost.itemName}
              category={selectedLost.category}
              className="w-28 h-24 rounded-lg shrink-0"
            />
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-mono text-cyan-400">
                Target Lost Report {selectedLost.isDemo ? '· Demo Data' : ''}
              </p>
              <h2 className="text-base font-semibold text-white truncate">
                {selectedLost.itemName}
              </h2>
              <p className="text-xs text-slate-400 line-clamp-2">{selectedLost.description}</p>
              <p className="text-xs font-mono text-slate-500 pt-1">
                {selectedLost.location} · {selectedLost.lostDate} {selectedLost.lostTime}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 rounded-xl bg-[#0C1428] border border-slate-800/90 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-slate-400">
                Engine:{' '}
                <strong className="text-cyan-400">
                  {session
                    ? session.mode === 'gemini'
                      ? 'Google Gemini (gemini-4-hydrogen)'
                      : 'DEMO MODE (Deterministic Engine)'
                    : forceDemoMode
                      ? 'DEMO MODE'
                      : 'Ready'}
                </strong>
              </span>
              {session?.topMatch && (
                <span className="text-sm font-mono font-bold tabular-nums text-emerald-400">
                  {session.topMatch.overallScore}% Match
                </span>
              )}
            </div>

            <p className="text-sm text-slate-200 leading-relaxed">
              {session
                ? session.summary
                : 'Select a target lost report and start the pipeline to trace visual fingerprints, semantic clues, campus zone distances, and private verification questions.'}
            </p>

            {session?.topMatch && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                <div className="text-xs text-slate-400">
                  Top Candidate: <span className="text-white font-medium">{candidateFound?.itemName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectMatch(session.topMatch!.id)}
                  className="px-4 py-1.5 text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 text-white rounded-lg transition-colors cursor-pointer"
                >
                  Open Match &amp; Verification
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7-Agent Live Pipeline Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {agents.map((agent, idx) => {
          const Icon = AGENT_ICONS[agent.agentName] || Cpu;
          const isActive = idx === activeIndex || agent.status === 'running';
          return (
            <motion.div
              key={agent.agentName}
              initial={{ opacity: 0.9, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className={`p-5 rounded-xl border transition-colors space-y-3 ${
                isActive
                  ? 'bg-[#111B33] border-cyan-500/60'
                  : 'bg-[#0C1428] border-slate-800/90'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#060B18] border border-slate-800 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{agent.agentName}</h3>
                    <p className="text-xs text-slate-400">{agent.task}</p>
                  </div>
                </div>

                <div className="text-right shrink-0 font-mono tabular-nums">
                  <span
                    className={`text-xs font-medium inline-flex items-center gap-1 ${
                      agent.status === 'completed'
                        ? 'text-emerald-400'
                        : agent.status === 'flagged'
                          ? 'text-amber-400'
                          : agent.status === 'running'
                            ? 'text-cyan-400'
                            : 'text-slate-500'
                    }`}
                  >
                    {agent.status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {agent.status}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">{agent.durationMs}ms</p>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-1.5 w-full rounded-full bg-[#060B18] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    agent.status === 'flagged'
                      ? 'bg-amber-400'
                      : agent.status === 'completed'
                        ? 'bg-cyan-400'
                        : 'bg-indigo-400'
                  }`}
                  style={{ width: `${agent.progress}%` }}
                />
              </div>

              <div className="text-xs text-slate-300 leading-relaxed bg-[#060B18]/70 border border-slate-800/80 rounded-lg p-3">
                {agent.findings}
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-500">Agent Result</span>
                <span className="font-mono font-medium text-cyan-300">{agent.resultSummary}</span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
