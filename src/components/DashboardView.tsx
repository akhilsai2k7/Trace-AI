import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Cpu,
  PlusCircle,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  AgentStepOutput,
  FoundItem,
  LostItem,
  MatchRecord,
  RecoveryRecord,
  VerificationRecord,
} from '../types/trace';
import { EvidenceImage } from './EvidenceImage';

interface DashboardViewProps {
  lostItems: LostItem[];
  foundItems: FoundItem[];
  matches: MatchRecord[];
  verifications: VerificationRecord[];
  recoveries: RecoveryRecord[];
  agentLogs: AgentStepOutput[];
  onNavigate: (
    tab:
      | 'dashboard'
      | 'report-lost'
      | 'report-found'
      | 'investigate'
      | 'matches'
      | 'map'
      | 'notifications'
      | 'admin'
  ) => void;
  onSelectMatch: (matchId: string) => void;
}

export function DashboardView({
  lostItems,
  foundItems,
  matches,
  verifications,
  recoveries,
  agentLogs,
  onNavigate,
  onSelectMatch,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [reportScope, setReportScope] = useState<'all' | 'lost' | 'found'>('all');

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    lostItems.forEach((i) => set.add(i.category));
    foundItems.forEach((i) => set.add(i.category));
    return Array.from(set);
  }, [lostItems, foundItems]);

  const metrics = useMemo(() => {
    const recoveredCount =
      recoveries.filter((r) => r.status === 'collected').length +
      lostItems.filter((i) => i.status === 'recovered' && !recoveries.some((r) => r.lostItemId === i.id)).length;
    const pendingVerifications = verifications.filter(
      (v) => v.status === 'pending_answers' || v.status === 'under_review' || v.status === 'escalated'
    ).length;
    const activeInvestigations = lostItems.filter(
      (i) => i.status === 'open' || i.status === 'investigating' || i.status === 'matched'
    ).length;

    return {
      totalLost: lostItems.length,
      totalFound: foundItems.length,
      potentialMatches: matches.length,
      recoveredCount,
      pendingVerifications,
      activeInvestigations,
    };
  }, [lostItems, foundItems, matches, verifications, recoveries]);

  const categoryBreakdown = useMemo(() => {
    const counts: Record<string, { lost: number; found: number }> = {};
    for (const item of lostItems) {
      counts[item.category] = counts[item.category] || { lost: 0, found: 0 };
      counts[item.category].lost += 1;
    }
    for (const item of foundItems) {
      counts[item.category] = counts[item.category] || { lost: 0, found: 0 };
      counts[item.category].found += 1;
    }
    return Object.entries(counts)
      .map(([name, val]) => ({ name, ...val, total: val.lost + val.found }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [lostItems, foundItems]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const combined = [
      ...(reportScope !== 'found'
        ? lostItems.map((i) => ({
            kind: 'Lost' as const,
            id: i.id,
            name: i.itemName,
            category: i.category,
            color: i.primaryColor,
            location: i.location,
            date: i.lostDate,
            time: i.lostTime,
            status: i.status,
            imageUrl: i.imageUrl,
            isDemo: i.isDemo,
          }))
        : []),
      ...(reportScope !== 'lost'
        ? foundItems.map((i) => ({
            kind: 'Found' as const,
            id: i.id,
            name: i.itemName,
            category: i.category,
            color: i.primaryColor,
            location: i.location,
            date: i.foundDate,
            time: i.foundTime,
            status: i.status,
            imageUrl: i.imageUrl,
            isDemo: i.isDemo,
          }))
        : []),
    ];

    return combined.filter((row) => {
      if (categoryFilter !== 'All' && row.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.location.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.color.toLowerCase().includes(q)
      );
    });
  }, [lostItems, foundItems, reportScope, categoryFilter, searchQuery]);

  const timelineEvents = useMemo(() => {
    const events = [
      ...matches.map((m) => {
        const lost = lostItems.find((l) => l.id === m.lostItemId);
        return {
          id: m.id,
          time: m.updatedAt,
          title: `${lost?.itemName ?? 'Item'} scored ${m.overallScore}% match`,
          detail: m.confidenceLabel,
        };
      }),
      ...recoveries.map((r) => ({
        id: r.id,
        time: r.updatedAt,
        title: `${r.itemName} (${r.referenceCode})`,
        detail: r.status === 'collected' ? 'Collected by owner' : `Ready at ${r.pickupLocation}`,
      })),
    ];
    return events.sort((a, b) => Date.parse(b.time) - Date.parse(a.time)).slice(0, 5);
  }, [matches, lostItems, recoveries]);

  return (
    <div className="space-y-8 pb-16">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Investigation Command Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Live overview of campus reports, weighted matches, pending verifications, and agent execution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('report-lost')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-cyan-500 text-slate-950 rounded-lg hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Report Lost
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report-found')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0C1428] border border-slate-700 text-slate-100 rounded-lg hover:border-cyan-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Report Found
          </button>
          <button
            type="button"
            onClick={() => onNavigate('investigate')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-indigo-500 text-white rounded-lg hover:bg-indigo-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5" />
            Run 7-Agent Scan
          </button>
        </div>
      </div>

      {/* 6 Real-Time Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          { label: 'Total Lost Items', value: metrics.totalLost, accent: 'text-white' },
          { label: 'Total Found Items', value: metrics.totalFound, accent: 'text-white' },
          { label: 'Potential Matches', value: metrics.potentialMatches, accent: 'text-cyan-400' },
          { label: 'Recovered Items', value: metrics.recoveredCount, accent: 'text-emerald-400' },
          { label: 'Pending Verifications', value: metrics.pendingVerifications, accent: 'text-amber-400' },
          { label: 'Active Investigations', value: metrics.activeInvestigations, accent: 'text-indigo-400' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="p-4 rounded-xl bg-[#0C1428] border border-slate-800/90"
          >
            <p className="text-xs text-slate-400">{kpi.label}</p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${kpi.accent}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Charts & Agent Execution Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category & Match Distribution Visualization */}
        <div className="lg:col-span-5 p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">Reports by Category</h2>
              <p className="text-xs text-slate-400 mt-0.5">Lost vs. found intake distribution</p>
            </div>
            <Activity className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          </div>

          <div className="space-y-3.5">
            {categoryBreakdown.map((cat) => {
              const maxVal = Math.max(1, ...categoryBreakdown.map((c) => Math.max(c.lost, c.found)));
              const lostWidth = Math.round((cat.lost / maxVal) * 100);
              const foundWidth = Math.round((cat.found / maxVal) * 100);
              return (
                <div key={cat.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200 font-medium">{cat.name}</span>
                    <span className="text-slate-400 font-mono tabular-nums">
                      {cat.lost} lost · {cat.found} found
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full bg-cyan-500 rounded-full transition-all"
                        style={{ width: `${lostWidth}%` }}
                      />
                    </div>
                    <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full transition-all"
                        style={{ width: `${foundWidth}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-800/80 flex items-center gap-6 text-xs text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-500" />
              Lost Reports
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" />
              Found Intake
            </span>
          </div>
        </div>

        {/* AI Agent Execution Monitor */}
        <div className="lg:col-span-7 p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">AI Agent Execution Monitor</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Latest 7-agent collaborative pipeline telemetry
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('investigate')}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              Full Console
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-800/70">
            {agentLogs.map((agent) => (
              <div
                key={agent.agentName}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-100">{agent.agentName}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span
                      className={
                        agent.status === 'completed'
                          ? 'text-emerald-400'
                          : agent.status === 'flagged'
                            ? 'text-amber-400'
                            : 'text-cyan-400'
                      }
                    >
                      {agent.status}
                    </span>
                  </div>
                  <p className="text-slate-400 truncate mt-0.5">{agent.findings}</p>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums text-slate-300 shrink-0">
                  <span>{agent.resultSummary}</span>
                  <span className="text-slate-500">{agent.durationMs}ms</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Matches & Investigation Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Recent Potential Matches</h2>
            <button
              type="button"
              onClick={() => onNavigate('matches')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              View All Matches
            </button>
          </div>

          <div className="divide-y divide-slate-800/80">
            {matches.map((match) => {
              const lost = lostItems.find((l) => l.id === match.lostItemId);
              const found = foundItems.find((f) => f.id === match.foundItemId);
              return (
                <div
                  key={match.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <EvidenceImage
                      src={lost?.imageUrl || found?.imageUrl}
                      alt={lost?.itemName || 'Matched item'}
                      category={lost?.category}
                      className="w-14 h-12 rounded-lg shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                        <span className="text-cyan-400 font-semibold">
                          {match.overallScore}% match
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{match.confidenceLabel}</span>
                        {match.isDemo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400">Demo Data</span>
                          </>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-white truncate mt-0.5">
                        {lost?.itemName ?? 'Lost Item'} ↔ {found?.itemName ?? 'Found Item'}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {lost?.location} · {match.status.replace('_', ' ')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMatch(match.id);
                      onNavigate('matches');
                    }}
                    className="px-3.5 py-2 text-xs font-medium bg-slate-900 border border-slate-700 hover:border-cyan-500/60 text-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Inspect &amp; Verify
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Investigation Timeline</h2>
            <ShieldCheck className="w-4 h-4 text-indigo-400" aria-hidden="true" />
          </div>
          <div className="space-y-4">
            {timelineEvents.map((ev) => (
              <div key={ev.id} className="border-b border-slate-800/70 pb-3 last:border-none last:pb-0">
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {new Date(ev.time).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
                <p className="text-sm font-medium text-slate-100 mt-0.5">{ev.title}</p>
                <p className="text-xs text-slate-400 mt-0.5">{ev.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Searchable & Filterable Reports Registry */}
      <div className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-white">Campus Item Registry</h2>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item, color, or location..."
                aria-label="Search campus item registry"
                className="pl-9 pr-3 py-1.5 text-xs bg-[#060B18] border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 w-60"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#060B18] border border-slate-800 rounded-lg">
              {(['all', 'lost', 'found'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setReportScope(scope)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors capitalize cursor-pointer ${
                    reportScope === scope
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {scope}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="px-3 py-1.5 text-xs bg-[#060B18] border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredReports.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No matching lost or found records found for your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-3 font-medium">Item</th>
                  <th className="pb-3 font-medium">Type</th>
                  <th className="pb-3 font-medium">Category</th>
                  <th className="pb-3 font-medium">Location</th>
                  <th className="pb-3 font-medium">Reported</th>
                  <th className="pb-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredReports.map((row) => (
                  <tr key={`${row.kind}-${row.id}`} className="hover:bg-slate-900/50 transition-colors">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <EvidenceImage
                          src={row.imageUrl}
                          alt={row.name}
                          category={row.category}
                          className="w-10 h-9 rounded-md shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-100 truncate">{row.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {row.color}
                            {row.isDemo ? ' · Demo Data' : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-slate-300">{row.kind}</td>
                    <td className="py-3 pr-4 text-slate-300">{row.category}</td>
                    <td className="py-3 pr-4 text-slate-300">{row.location}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-400">
                      {row.date} {row.time}
                    </td>
                    <td className="py-3 text-right font-mono capitalize text-cyan-400">
                      {row.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
