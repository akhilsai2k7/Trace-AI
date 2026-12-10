import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Cpu,
  Eye,
  FileSearch,
  MapPin,
  PackageCheck,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { DEMO_IMAGES } from '../data/demoSeed';
import { EvidenceImage } from './EvidenceImage';
import { TraceLogo } from './TraceLogo';

interface LandingPageProps {
  stats: {
    lostCount: number;
    foundCount: number;
    matchCount: number;
    recoveredCount: number;
  };
  onNavigate: (tab: 'landing' | 'dashboard' | 'report-lost' | 'report-found' | 'investigate' | 'matches' | 'map' | 'notifications' | 'admin') => void;
}

const SEVEN_AGENTS = [
  {
    name: '01. Vision Agent',
    icon: Eye,
    summary:
      'Extracts structured visual fingerprints—colors, shape, brand clues, and visible hardware—from uploaded item photos.',
  },
  {
    name: '02. Description Agent',
    icon: FileSearch,
    summary:
      'Performs semantic natural-language comparison, aligning synonyms like rucksack and backpack across reports.',
  },
  {
    name: '03. Location Agent',
    icon: MapPin,
    summary:
      'Evaluates campus building proximity and chronological timestamps between loss and discovery windows.',
  },
  {
    name: '04. Matching Agent',
    icon: Cpu,
    summary:
      'Computes a transparent weighted match score across visual, text, location, time, and category evidence.',
  },
  {
    name: '05. Verification Agent',
    icon: ShieldCheck,
    summary:
      'Generates private ownership questions from confidential clues without ever exposing answers to claimants.',
  },
  {
    name: '06. Notification Agent',
    icon: Bell,
    summary:
      'Dispatches match alerts, verification requests, and collection-ready notices to rightful owners.',
  },
  {
    name: '07. Recovery Agent',
    icon: PackageCheck,
    summary:
      'Issues recovery reference IDs, coordinates security desk handoff, and records verified collection.',
  },
];

const DEMO_STORIES = [
  {
    id: 'story-1',
    item: 'Espresso Brown Leather Cardholder',
    location: 'Main Entrance -> North Gate Lodge',
    matchScore: '95% match',
    recoveryTime: '42 min turnaround',
    reference: 'TRC-2026-3982',
    image: DEMO_IMAGES.wallet,
    detail:
      'Matched leather texture and transit pass clues; verified by campus security and returned same afternoon.',
  },
  {
    id: 'story-2',
    item: 'Navy Insulated Steel Bottle',
    location: 'Sports Ground -> Athletics Pavilion',
    matchScore: '94% match',
    recoveryTime: '14 hr turnaround',
    reference: 'TRC-2026-4108',
    image: DEMO_IMAGES.bottle,
    detail:
      'Owner confirmed laser-etched bottom initials and base dent via private Verification Agent challenge.',
  },
  {
    id: 'story-3',
    item: 'Black Nylon Campus Backpack',
    location: 'Central Library -> Atrium Security Kiosk',
    matchScore: '92% match',
    recoveryTime: 'Active verification',
    reference: 'Pending claim',
    image: DEMO_IMAGES.lostBackpack,
    detail:
      'Vision Agent linked matching crimson zipper pulls and side mesh pocket across student and finder photos.',
  },
];

export function LandingPage({ stats, onNavigate }: LandingPageProps) {
  return (
    <div className="space-y-24 pb-20">
      {/* Hero Split */}
      <section className="pt-8 lg:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium tracking-wide text-cyan-400">
              TRACE AI · The Intelligent Lost &amp; Found Investigation System
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
              Lost Something? Let AI Find It.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              An intelligent recovery network that investigates every clue, connects lost and found belongings, and brings them back to their rightful owners.
            </p>
            <p className="text-sm text-slate-400 italic">
              &ldquo;Every lost item has a story. Every clue leads to a recovery.&rdquo;
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('report-lost')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-cyan-500 text-slate-950 rounded-lg hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Report Lost Item
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('report-found')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-[#0C1428] text-slate-100 border border-slate-700 hover:border-cyan-500/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Report Found Item
              </button>
              <button
                type="button"
                onClick={() => onNavigate('investigate')}
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-cyan-300 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4" />
                Explore Investigation Center
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 relative">
            <div className="relative h-full min-h-[340px] lg:min-h-[430px] rounded-xl overflow-hidden border border-slate-800 bg-[#0C1428]">
              <EvidenceImage
                src={DEMO_IMAGES.hero}
                alt="TRACE AI optical investigation scanner analyzing campus backpack and personal belongings"
                className="w-full h-full lg:h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#060B18] via-[#060B18]/30 to-transparent pointer-events-none" />

              {/* Subtle animated optical scan line */}
              <motion.div
                aria-hidden="true"
                initial={{ y: -20, opacity: 0.45 }}
                animate={{ y: 320, opacity: [0.35, 0.75, 0.35] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/75 to-transparent pointer-events-none"
              />

              <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-cyan-300">
                    Vision Fingerprint · Black Nylon Backpack
                  </p>
                  <p className="text-sm font-medium text-white mt-0.5">
                    7 specialized agents cross-checking visual, semantic, and campus zone signals
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-300 shrink-0">
                  Demo Scenario Active
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 4-column Platform Statistics Strip */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-slate-800/90 rounded-xl bg-[#0C1428]/90 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/90">
          <div className="p-5">
            <p className="text-xs text-slate-400">Active Lost Reports</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
              {stats.lostCount}
            </p>
            <p className="text-xs text-slate-500 mt-1">Indexed with visual metadata</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-slate-400">Found Submissions</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
              {stats.foundCount}
            </p>
            <p className="text-xs text-slate-500 mt-1">Logged across 7 campus zones</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-slate-400">AI Candidate Matches</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-cyan-400 mt-1">
              {stats.matchCount}
            </p>
            <p className="text-xs text-slate-500 mt-1">Weighted multi-agent scoring</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-slate-400">Items Recovered</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
              {stats.recoveredCount}
            </p>
            <p className="text-xs text-slate-500 mt-1">Verified &amp; handed off safely</p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="space-y-8 border-t border-slate-800/80 pt-16">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            From Report to Safe Collection in Four Steps
          </h2>
          <p className="text-sm sm:text-base text-slate-400 mt-2">
            Every submission passes through multimodal inspection, transparent scoring, and private ownership verification before handoff.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              step: '01. Capture Clues',
              text: 'Students or campus staff submit item photos, locations, timestamps, and private identifying details.',
            },
            {
              step: '02. Multi-Agent Investigation',
              text: 'Vision, Description, Location, and Matching agents compare every candidate pair using weighted scoring.',
            },
            {
              step: '03. Private Verification',
              text: 'The Verification Agent asks confidential ownership questions—never exposing private answers to claimants.',
            },
            {
              step: '04. Admin Sign-Off & Pickup',
              text: 'Campus administrators review evidence, approve the claim, and issue a secure collection reference code.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-2.5"
            >
              <h3 className="text-base font-semibold text-white">{item.step}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Seven AI Agents */}
      <section className="space-y-8 border-t border-slate-800/80 pt-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Seven Specialized AI Agents Working in Concert
            </h2>
            <p className="text-sm sm:text-base text-slate-400 mt-2">
              Each investigation orchestrates seven focused backend functions—inspectable in real time inside the Investigation Control Center.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('investigate')}
            className="inline-flex items-center gap-2 text-sm font-medium text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Investigation Center
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {SEVEN_AGENTS.map((agent) => {
            const Icon = agent.icon;
            return (
              <div
                key={agent.name}
                className="p-5 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">{agent.name}</h3>
                  <Icon className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                </div>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  {agent.summary}
                </p>
              </div>
            );
          })}
          <div className="p-5 rounded-xl bg-[#111B33] border border-indigo-500/30 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-white">Live Pipeline Orchestration</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Run the full 7-agent workflow on our seeded Black Backpack scenario or your own newly submitted item.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('investigate')}
              className="w-full py-2.5 px-4 text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 text-white rounded-lg transition-colors cursor-pointer"
            >
              Launch 7-Agent Run
            </button>
          </div>
        </div>
      </section>

      {/* Recovery Stories (Clearly Labeled Demo Data) */}
      <section className="space-y-8 border-t border-slate-800/80 pt-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-amber-400">
              DEMO DATA · Sample Campus Recovery Records
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
              Recent Verified Recoveries
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('matches')}
            className="inline-flex items-center gap-2 text-sm font-medium text-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            Inspect Match Breakdowns
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {DEMO_STORIES.map((story) => (
            <article
              key={story.id}
              className="rounded-xl overflow-hidden bg-[#0C1428] border border-slate-800/90 flex flex-col"
            >
              <EvidenceImage
                src={story.image}
                alt={story.item}
                className="w-full aspect-[4/3]"
              />
              <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                    <span className="text-emerald-400">{story.matchScore}</span>
                    <span aria-hidden="true">·</span>
                    <span>{story.recoveryTime}</span>
                    <span aria-hidden="true">·</span>
                    <span>Demo</span>
                  </div>
                  <h3 className="text-base font-semibold text-white">{story.item}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{story.detail}</p>
                </div>
                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400 font-mono">
                  <span className="truncate">{story.location}</span>
                  <span className="text-cyan-400 shrink-0 ml-2">{story.reference}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 pt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-slate-500">
        <div className="flex items-center gap-3">
          <TraceLogo className="w-7 h-7" />
          <div>
            <p className="text-sm font-semibold text-slate-200">TRACE AI</p>
            <p>The Intelligent Lost &amp; Found Investigation System</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-slate-400">
          <button type="button" onClick={() => onNavigate('dashboard')} className="hover:text-white cursor-pointer">
            Dashboard
          </button>
          <button type="button" onClick={() => onNavigate('investigate')} className="hover:text-white cursor-pointer">
            Investigation Center
          </button>
          <button type="button" onClick={() => onNavigate('map')} className="hover:text-white cursor-pointer">
            Campus Explorer
          </button>
          <button type="button" onClick={() => onNavigate('admin')} className="hover:text-white cursor-pointer">
            Admin Console
          </button>
        </div>
        <div className="flex items-center gap-1.5 text-slate-400">
          <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
          <span>Built for Cloud Run &amp; Campus Security</span>
        </div>
      </footer>
    </div>
  );
}
