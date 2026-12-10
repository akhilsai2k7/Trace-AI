import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  Shield,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AgentStepOutput,
  FoundItem,
  LostItem,
  MatchRecord,
  RecoveryRecord,
  UserProfile,
  VerificationRecord,
} from '../types/trace';

interface AdminPanelViewProps {
  currentUser: UserProfile | null;
  lostItems: LostItem[];
  foundItems: FoundItem[];
  matches: MatchRecord[];
  verifications: VerificationRecord[];
  recoveries: RecoveryRecord[];
  agentLogs: AgentStepOutput[];
  onApproveVerification: (verificationId: string) => Promise<void>;
  onRejectVerification: (verificationId: string) => Promise<void>;
  onMarkCollected: (recoveryId: string) => Promise<void>;
  onFlagReport: (kind: 'lost' | 'found', id: string) => Promise<void>;
}

export function AdminPanelView({
  currentUser,
  lostItems,
  foundItems,
  matches,
  verifications,
  recoveries,
  agentLogs,
  onApproveVerification,
  onRejectVerification,
  onMarkCollected,
  onFlagReport,
}: AdminPanelViewProps) {
  const [activeTab, setActiveTab] = useState<'verifications' | 'recoveries' | 'reports' | 'logs' | 'users'>('verifications');
  const [adminPreviewEnabled, setAdminPreviewEnabled] = useState(true);
  const [busyId, setBusyId] = useState<string>('');

  const isAuthorizedAdmin = currentUser?.role === 'admin' || (!currentUser && adminPreviewEnabled);

  async function runAction(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Campus Security Administrator Console
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Role-protected verification sign-off, recovery desk tracking, duplicate flagging, and agent audit logs.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <Shield className="w-4 h-4 text-cyan-400" />
          <span className="font-mono text-slate-300">
            Role:{' '}
            <strong className="text-cyan-400">
              {currentUser?.role === 'admin'
                ? 'Verified Admin'
                : !currentUser
                  ? 'Demo Admin Preview'
                  : 'Standard Student (Read-Only)'}
            </strong>
          </span>
          {!currentUser && (
            <button
              type="button"
              onClick={() => setAdminPreviewEnabled((v) => !v)}
              className="px-2.5 py-1 bg-[#0C1428] border border-slate-700 rounded-md text-slate-300 hover:text-white cursor-pointer"
            >
              {adminPreviewEnabled ? 'Simulate Student' : 'Enable Admin Demo'}
            </button>
          )}
        </div>
      </div>

      {!isAuthorizedAdmin && (
        <div className="p-6 rounded-xl bg-amber-950/30 border border-amber-500/40 text-amber-200 text-sm flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Administrator Authorization Required</p>
            <p className="text-xs text-amber-200/80 mt-1">
              Firestore security rules restrict verification approvals, recovery releases, and user role changes to verified campus administrators.
            </p>
          </div>
        </div>
      )}

      {/* Segmented Console Navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0C1428] border border-slate-800 rounded-lg self-start w-fit">
        {(
          [
            { id: 'verifications', label: `Verifications (${verifications.length})` },
            { id: 'recoveries', label: `Recoveries (${recoveries.length})` },
            { id: 'reports', label: `Reports (${lostItems.length + foundItems.length})` },
            { id: 'logs', label: `Agent Logs (${agentLogs.length})` },
            { id: 'users', label: 'Access Control' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === tab.id ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Verifications */}
      {activeTab === 'verifications' && (
        <div className="space-y-4">
          {verifications.map((ver) => {
            const lost = lostItems.find((l) => l.id === ver.lostItemId);
            const match = matches.find((m) => m.id === ver.matchId);
            return (
              <div
                key={ver.id}
                className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-cyan-400">
                      Verification {ver.id} · Match {match?.overallScore ?? 0}%
                      {ver.isDemo ? ' · Demo Data' : ''}
                    </p>
                    <h2 className="text-base font-semibold text-white mt-0.5">
                      {lost?.itemName ?? ver.lostItemId}
                    </h2>
                  </div>
                  <span className="text-xs font-mono capitalize text-amber-400">
                    {ver.status.replace('_', ' ')} · Attempts {ver.attempts}/{ver.maxAttempts}
                  </span>
                </div>

                {ver.claimantAnswers && ver.claimantAnswers.length > 0 ? (
                  <div className="space-y-2 bg-[#060B18] border border-slate-800 rounded-lg p-4 text-xs">
                    {ver.questions.map((q, i) => (
                      <div key={i}>
                        <p className="text-slate-400">Q{i + 1}: {q}</p>
                        <p className="text-slate-100 font-medium mt-0.5">
                          Claimant Answer: {ver.claimantAnswers?.[i] || '—'}
                        </p>
                      </div>
                    ))}
                    {ver.evaluationSummary && (
                      <p className="pt-2 border-t border-slate-800 text-cyan-300">
                        Verification Agent ({ver.evaluationScore ?? 0}%): {ver.evaluationSummary}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    Waiting for claimant to submit answers to {ver.questions.length} private questions.
                  </p>
                )}

                {isAuthorizedAdmin && ver.status !== 'approved' && ver.status !== 'rejected' && (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busyId === ver.id}
                      onClick={() => void runAction(ver.id, () => onApproveVerification(ver.id))}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Approve Ownership &amp; Issue Recovery Code
                    </button>
                    <button
                      type="button"
                      disabled={busyId === ver.id}
                      onClick={() => void runAction(ver.id, () => onRejectVerification(ver.id))}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-rose-950/60 border border-rose-500/40 hover:bg-rose-900/60 text-rose-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject Claim
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Recoveries */}
      {activeTab === 'recoveries' && (
        <div className="space-y-4">
          {recoveries.map((rec) => (
            <div
              key={rec.id}
              className="p-5 rounded-xl bg-[#0C1428] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-xs font-mono text-cyan-400">
                  {rec.referenceCode} · {rec.status.replace(/_/g, ' ')}
                  {rec.isDemo ? ' · Demo Data' : ''}
                </p>
                <h2 className="text-base font-semibold text-white">{rec.itemName}</h2>
                <p className="text-xs text-slate-400">Collection Desk: {rec.pickupLocation}</p>
              </div>
              {isAuthorizedAdmin && rec.status === 'ready_for_collection' && (
                <button
                  type="button"
                  disabled={busyId === rec.id}
                  onClick={() => void runAction(rec.id, () => onMarkCollected(rec.id))}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <PackageCheck className="w-4 h-4" />
                  Confirm Physical Handoff
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Reports Management */}
      {activeTab === 'reports' && (
        <div className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="pb-3 font-medium">Report</th>
                <th className="pb-3 font-medium">Kind</th>
                <th className="pb-3 font-medium">Location</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium text-right">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {lostItems.map((i) => (
                <tr key={i.id}>
                  <td className="py-3 pr-4 font-medium text-white">{i.itemName}</td>
                  <td className="py-3 pr-4 text-slate-400">Lost</td>
                  <td className="py-3 pr-4 text-slate-300">{i.location}</td>
                  <td className="py-3 pr-4 font-mono capitalize text-cyan-400">{i.status}</td>
                  <td className="py-3 text-right">
                    {isAuthorizedAdmin && i.status !== 'flagged' && (
                      <button
                        type="button"
                        onClick={() => void onFlagReport('lost', i.id)}
                        className="px-2.5 py-1 text-xs bg-amber-950/50 border border-amber-500/40 text-amber-300 rounded-md hover:bg-amber-900/50 cursor-pointer"
                      >
                        Flag Suspicious
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {foundItems.map((i) => (
                <tr key={i.id}>
                  <td className="py-3 pr-4 font-medium text-white">{i.itemName}</td>
                  <td className="py-3 pr-4 text-slate-400">Found</td>
                  <td className="py-3 pr-4 text-slate-300">{i.location}</td>
                  <td className="py-3 pr-4 font-mono capitalize text-cyan-400">{i.status}</td>
                  <td className="py-3 text-right">
                    {isAuthorizedAdmin && i.status !== 'flagged' && (
                      <button
                        type="button"
                        onClick={() => void onFlagReport('found', i.id)}
                        className="px-2.5 py-1 text-xs bg-amber-950/50 border border-amber-500/40 text-amber-300 rounded-md hover:bg-amber-900/50 cursor-pointer"
                      >
                        Flag Duplicate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: Agent Logs */}
      {activeTab === 'logs' && (
        <div className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-3">
          {agentLogs.map((log, i) => (
            <div
              key={`${log.agentName}-${i}`}
              className="p-3.5 rounded-lg bg-[#060B18] border border-slate-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <span className="font-semibold text-white">{log.agentName}</span>
                <span className="text-slate-500 mx-2">·</span>
                <span className="text-slate-400">{log.findings}</span>
              </div>
              <span className="font-mono tabular-nums text-cyan-400 shrink-0">
                {log.durationMs}ms · {log.status}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Tab 5: Users & Permissions */}
      {activeTab === 'users' && (
        <div className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-4">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">Role-Based Security Matrix</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-lg bg-[#060B18] border border-slate-800 space-y-1.5">
              <p className="font-semibold text-white">Student / Reporter</p>
              <p className="text-slate-400">
                Submit lost &amp; found items, trigger 7-agent scans, answer private verification questions, view own notifications.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#060B18] border border-slate-800 space-y-1.5">
              <p className="font-semibold text-white">Campus Security Staff</p>
              <p className="text-slate-400">
                Log found intake items, coordinate physical collection desk handoffs, and review location activity.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#060B18] border border-slate-800 space-y-1.5">
              <p className="font-semibold text-cyan-400">Administrator (RBAC)</p>
              <p className="text-slate-400">
                Approve/reject ownership claims, release recovery codes, moderate flagged reports, and inspect full agent audit logs.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
