import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Bell, LogIn, LogOut, Menu, X } from 'lucide-react';
import {
  DEMO_AGENT_LOGS,
  DEMO_FOUND_ITEMS,
  DEMO_LOST_ITEMS,
  DEMO_MATCHES,
  DEMO_NOTIFICATIONS,
  DEMO_RECOVERY_RECORDS,
  DEMO_VERIFICATIONS,
} from './data/demoSeed';
import { resolveCampusLocation } from './data/campusLocations';
import {
  auth,
  isFirebaseReady,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  createFoundItemInFirestore,
  createLostItemInFirestore,
  ensureUserProfile,
  fetchCampusFoundItems,
  fetchCampusLostItems,
  markNotificationReadInFirestore,
  saveInvestigationArtifactsToFirestore,
  saveRecoveryRecordInFirestore,
  saveVerificationInFirestore,
} from './lib/firestoreStore';
import { scoreLostFoundPair } from './lib/matchingEngine';
import type {
  AgentStepOutput,
  FoundItem,
  InvestigationSession,
  LostItem,
  MatchRecord,
  NotificationRecord,
  RecoveryRecord,
  UserProfile,
  VerificationRecord,
} from './types/trace';
import { AdminPanelView } from './components/AdminPanelView';
import { CampusMapView } from './components/CampusMapView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InvestigationCenterView } from './components/InvestigationCenterView';
import { LandingPage } from './components/LandingPage';
import { MatchAndVerifyView } from './components/MatchAndVerifyView';
import { NotificationsView } from './components/NotificationsView';
import { ReportFormView } from './components/ReportFormView';
import { TraceLogo } from './components/TraceLogo';

type NavTab =
  | 'landing'
  | 'dashboard'
  | 'report-lost'
  | 'report-found'
  | 'investigate'
  | 'matches'
  | 'map'
  | 'notifications'
  | 'admin';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('landing');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);
  const [forceDemoMode, setForceDemoMode] = useState<boolean>(false);

  // Core application state (pre-seeded with clearly labeled Demo Data so every workflow works out of the box)
  const [lostItems, setLostItems] = useState<LostItem[]>(DEMO_LOST_ITEMS);
  const [foundItems, setFoundItems] = useState<FoundItem[]>(DEMO_FOUND_ITEMS);
  const [matches, setMatches] = useState<MatchRecord[]>(DEMO_MATCHES);
  const [verifications, setVerifications] = useState<VerificationRecord[]>(DEMO_VERIFICATIONS);
  const [notifications, setNotifications] = useState<NotificationRecord[]>(DEMO_NOTIFICATIONS);
  const [recoveries, setRecoveries] = useState<RecoveryRecord[]>(DEMO_RECOVERY_RECORDS);
  const [agentLogs, setAgentLogs] = useState<AgentStepOutput[]>(DEMO_AGENT_LOGS);
  const [selectedMatchId, setSelectedMatchId] = useState<string>(DEMO_MATCHES[0]?.id ?? '');

  useEffect(() => {
    void testFirestoreConnection();
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { geminiConfigured?: boolean }) => {
        setGeminiConfigured(Boolean(d.geminiConfigured));
      })
      .catch(() => setGeminiConfigured(false));
  }, []);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setAuthToken(null);
        setAuthReady(true);
        return;
      }
      try {
        const token = await fbUser.getIdToken();
        setAuthToken(token);
        const profile = await ensureUserProfile({
          uid: fbUser.uid,
          displayName: fbUser.displayName,
          email: fbUser.email,
          emailVerified: fbUser.emailVerified,
        });
        setCurrentUser(profile);

        // Fetch live Firestore campus reports and merge cleanly ahead of demo records
        const [liveLost, liveFound] = await Promise.all([
          fetchCampusLostItems(),
          fetchCampusFoundItems(),
        ]);
        if (liveLost.length > 0) {
          setLostItems((prev) => {
            const ids = new Set(liveLost.map((i) => i.id));
            return [...liveLost, ...prev.filter((p) => !ids.has(p.id))];
          });
        }
        if (liveFound.length > 0) {
          setFoundItems((prev) => {
            const ids = new Set(liveFound.map((i) => i.id));
            return [...liveFound, ...prev.filter((p) => !ids.has(p.id))];
          });
        }
      } catch (err) {
        console.error('Auth/Firestore sync error:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const stats = useMemo(
    () => ({
      lostCount: lostItems.length,
      foundCount: foundItems.length,
      matchCount: matches.length,
      recoveredCount: recoveries.filter((r) => r.status === 'collected').length,
    }),
    [lostItems, foundItems, matches, recoveries]
  );

  async function handleGoogleSignIn() {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign-in cancelled or failed:', err);
    }
  }

  async function runAutomaticInvestigationForLost(item: LostItem, currentFoundPool: FoundItem[]) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/investigate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          lostItem: item,
          foundItems: currentFoundPool,
          forceDemo: forceDemoMode,
        }),
      });
      if (!res.ok) return;
      const session = (await res.json()) as InvestigationSession;
      handleInvestigationComplete(session);
    } catch (err) {
      console.error('Auto-investigation failed:', err);
    }
  }

  async function handleSubmitLost(item: LostItem) {
    setLostItems((prev) => [item, ...prev]);
    if (currentUser) {
      await createLostItemInFirestore(item);
    }
    await runAutomaticInvestigationForLost(item, foundItems);
  }

  async function handleSubmitFound(item: FoundItem) {
    const nextFound = [item, ...foundItems];
    setFoundItems(nextFound);
    if (currentUser) {
      await createFoundItemInFirestore(item);
    }

    // Evaluate against all open lost items using Matching Engine
    const bestLost = lostItems
      .filter((l) => l.status !== 'recovered')
      .map((l) => ({ lost: l, score: scoreLostFoundPair(l, item) }))
      .sort((a, b) => b.score.overallScore - a.score.overallScore)[0];

    if (bestLost && bestLost.score.overallScore >= 45) {
      const nowIso = new Date().toISOString();
      const newMatch: MatchRecord = {
        id: `match-${bestLost.lost.id}-${item.id}`,
        lostItemId: bestLost.lost.id,
        foundItemId: item.id,
        lostOwnerId: bestLost.lost.ownerId,
        finderId: item.finderId,
        ...bestLost.score,
        status: bestLost.score.overallScore >= 65 ? 'verification_requested' : 'pending',
        isDemo: !currentUser,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setMatches((prev) => [newMatch, ...prev.filter((m) => m.id !== newMatch.id)]);

      const notif: NotificationRecord = {
        id: `notif-${Date.now()}`,
        recipientId: bestLost.lost.ownerId,
        matchId: newMatch.id,
        category: 'potential_match',
        title: `Potential Match: ${bestLost.lost.itemName} (${newMatch.overallScore}%)`,
        message: `A new found item submitted at ${item.location} scored ${newMatch.overallScore}% against your lost report.`,
        read: false,
        isDemo: !currentUser,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setNotifications((prev) => [notif, ...prev]);
    }
  }

  function handleInvestigationComplete(session: InvestigationSession) {
    if (session.agents.length > 0) {
      setAgentLogs(session.agents);
    }
    if (session.topMatch) {
      const top = session.topMatch;
      setMatches((prev) => [top, ...prev.filter((m) => m.id !== top.id)]);
      setSelectedMatchId(top.id);

      const notif: NotificationRecord = {
        id: `notif-${Date.now()}`,
        recipientId: top.lostOwnerId,
        matchId: top.id,
        category: 'potential_match',
        title: `Investigation Match Found (${top.overallScore}%)`,
        message: top.explanation,
        read: false,
        isDemo: top.isDemo,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
      };
      setNotifications((prev) => [notif, ...prev]);

      if (currentUser) {
        void saveInvestigationArtifactsToFirestore({
          ownerId: currentUser.uid,
          investigationId: session.id,
          targetItemId: session.targetItemId,
          mode: session.mode,
          summary: session.summary,
          status: session.status,
          agents: session.agents,
          match: top,
          notification: notif,
        });
      }
    }
  }

  async function handleStartVerification(verification: VerificationRecord) {
    setVerifications((prev) => [verification, ...prev.filter((v) => v.id !== verification.id)]);
    if (currentUser) {
      await saveVerificationInFirestore(verification);
    }
  }

  async function handleSubmitVerificationAnswers(
    verificationId: string,
    answers: string[],
    evaluation: { score: number; decision: string; summary: string }
  ) {
    const nowIso = new Date().toISOString();
    const nextStatus =
      evaluation.decision === 'approved_candidate' ? 'under_review' : 'escalated';

    setVerifications((prev) =>
      prev.map((v) =>
        v.id === verificationId
          ? {
              ...v,
              claimantAnswers: answers,
              attempts: v.attempts + 1,
              evaluationScore: evaluation.score,
              evaluationSummary: evaluation.summary,
              status: nextStatus,
              updatedAt: nowIso,
            }
          : v
      )
    );
  }

  async function handleApproveVerification(verificationId: string) {
    const ver = verifications.find((v) => v.id === verificationId);
    if (!ver) return;
    const lost = lostItems.find((l) => l.id === ver.lostItemId);
    const found = foundItems.find((f) => f.id === ver.foundItemId);
    const nowIso = new Date().toISOString();
    const desk =
      resolveCampusLocation(found?.location || lost?.location || '')?.securityDesk ||
      'Central Campus Security Desk';
    const refCode = `TRC-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    setVerifications((prev) =>
      prev.map((v) =>
        v.id === verificationId
          ? {
              ...v,
              status: 'approved',
              reviewedBy: currentUser?.displayName || 'Campus Security Admin',
              updatedAt: nowIso,
            }
          : v
      )
    );

    setMatches((prev) =>
      prev.map((m) => (m.id === ver.matchId ? { ...m, status: 'verified', updatedAt: nowIso } : m))
    );

    const newRec: RecoveryRecord = {
      id: `rec-${Date.now()}`,
      referenceCode: refCode,
      matchId: ver.matchId,
      lostItemId: ver.lostItemId,
      foundItemId: ver.foundItemId,
      claimantId: ver.claimantId,
      finderId: found?.finderId || 'campus-desk',
      itemName: lost?.itemName || 'Verified Item',
      pickupLocation: desk,
      status: 'ready_for_collection',
      isDemo: ver.isDemo,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setRecoveries((prev) => [newRec, ...prev]);

    const notif: NotificationRecord = {
      id: `notif-${Date.now()}`,
      recipientId: ver.claimantId,
      matchId: ver.matchId,
      category: 'collection_pending',
      title: `Ready for Collection: ${newRec.itemName}`,
      message: `Your ownership verification was approved. Present reference ${refCode} at ${desk}.`,
      read: false,
      isDemo: ver.isDemo,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setNotifications((prev) => [notif, ...prev]);

    if (currentUser && currentUser.role === 'admin') {
      await saveRecoveryRecordInFirestore(newRec);
    }
  }

  async function handleRejectVerification(verificationId: string) {
    const nowIso = new Date().toISOString();
    setVerifications((prev) =>
      prev.map((v) =>
        v.id === verificationId ? { ...v, status: 'rejected', updatedAt: nowIso } : v
      )
    );
  }

  async function handleMarkCollected(recoveryId: string) {
    const nowIso = new Date().toISOString();
    const rec = recoveries.find((r) => r.id === recoveryId);
    setRecoveries((prev) =>
      prev.map((r) => (r.id === recoveryId ? { ...r, status: 'collected', updatedAt: nowIso } : r))
    );
    if (rec) {
      setLostItems((prev) =>
        prev.map((l) => (l.id === rec.lostItemId ? { ...l, status: 'recovered', updatedAt: nowIso } : l))
      );
      setFoundItems((prev) =>
        prev.map((f) => (f.id === rec.foundItemId ? { ...f, status: 'recovered', updatedAt: nowIso } : f))
      );
      setMatches((prev) =>
        prev.map((m) => (m.id === rec.matchId ? { ...m, status: 'recovered', updatedAt: nowIso } : m))
      );
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          recipientId: rec.claimantId,
          matchId: rec.matchId,
          category: 'item_recovered',
          title: `Item Recovered: ${rec.itemName}`,
          message: `Handoff confirmed under reference ${rec.referenceCode} at ${rec.pickupLocation}.`,
          read: false,
          isDemo: rec.isDemo,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        ...prev,
      ]);
    }
  }

  async function handleFlagReport(kind: 'lost' | 'found', id: string) {
    const nowIso = new Date().toISOString();
    if (kind === 'lost') {
      setLostItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, status: 'flagged', updatedAt: nowIso } : i))
      );
    } else {
      setFoundItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, status: 'flagged', updatedAt: nowIso } : i))
      );
    }
  }

  function handleMarkNotificationRead(id: string) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (currentUser) {
      void markNotificationReadInFirestore(id);
    }
  }

  function handleMarkAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  const navLinks: Array<{ id: NavTab; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'investigate', label: 'Investigate' },
    { id: 'matches', label: 'Matches' },
    { id: 'map', label: 'Campus Map' },
    { id: 'admin', label: 'Admin' },
  ];

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#060B18] text-slate-100 flex flex-col">
        {/* Clean 3-Zone Top Bar Contract */}
        <header className="sticky top-0 z-40 bg-[#060B18]/90 backdrop-blur-md border-b border-slate-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Brand Wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('landing')}
              className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <TraceLogo className="w-8 h-8" />
              <span>TRACE AI</span>
            </button>

            {/* Zone 2: 5 concise single-line navigation links */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              {navLinks.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => setActiveTab(link.id)}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeTab === link.id
                      ? 'text-cyan-400'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {link.label}
                </button>
              ))}
            </nav>

            {/* Zone 3: Primary Action + Mobile Menu Trigger */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                aria-label={`Notifications (${unreadNotifications} unread)`}
                className="relative p-2 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-cyan-500 text-slate-950 text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              {isFirebaseReady && authReady && (
                currentUser ? (
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0C1428] border border-slate-700 hover:border-slate-500 text-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle navigation menu"
                className="md:hidden p-2 text-slate-300 hover:text-white cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="md:hidden border-t border-slate-800 bg-[#0C1428] px-4 py-3 space-y-2">
              {[
                { id: 'landing' as const, label: 'Overview' },
                ...navLinks,
                { id: 'report-lost' as const, label: 'Report Lost' },
                { id: 'report-found' as const, label: 'Report Found' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`block w-full text-left px-3 py-2 text-sm rounded-lg ${
                    activeTab === item.id
                      ? 'bg-cyan-500/15 text-cyan-400 font-semibold'
                      : 'text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </header>

        {/* Sub-bar context strip for Demo Mode / Gemini runtime status (strictly factual, no fake telemetry) */}
        <div className="border-b border-slate-900 bg-[#080F20]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Mode:{' '}
                <strong className={forceDemoMode || !geminiConfigured ? 'text-amber-400' : 'text-cyan-400'}>
                  {forceDemoMode || !geminiConfigured ? 'DEMO MODE (Sample Dataset + Deterministic AI)' : 'Live Gemini + Firestore'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {currentUser
                  ? `Signed in as ${currentUser.displayName} (${currentUser.role})`
                  : 'Guest Preview (Sign in with Google to save reports to Firestore)'}
              </span>
            </div>

            <div className="flex items-center gap-4">
              {geminiConfigured && (
                <button
                  type="button"
                  onClick={() => setForceDemoMode((v) => !v)}
                  className="text-xs text-slate-300 hover:text-white underline-offset-2 hover:underline cursor-pointer"
                >
                  {forceDemoMode ? 'Switch to Live Gemini' : 'Use Demo Mode'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('report-lost')}
                className="text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                + Report Lost
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('report-found')}
                className="text-xs text-indigo-300 hover:text-indigo-200 cursor-pointer"
              >
                + Report Found
              </button>
            </div>
          </div>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-8">
          {activeTab === 'landing' && (
            <LandingPage stats={stats} onNavigate={setActiveTab} />
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              lostItems={lostItems}
              foundItems={foundItems}
              matches={matches}
              verifications={verifications}
              recoveries={recoveries}
              agentLogs={agentLogs}
              onNavigate={setActiveTab}
              onSelectMatch={(id) => setSelectedMatchId(id)}
            />
          )}

          {(activeTab === 'report-lost' || activeTab === 'report-found') && (
            <ReportFormView
              mode={activeTab === 'report-lost' ? 'lost' : 'found'}
              existingLostItems={lostItems}
              existingFoundItems={foundItems}
              userUid={currentUser?.uid}
              userEmail={currentUser?.email}
              userName={currentUser?.displayName}
              authToken={authToken}
              forceDemoMode={forceDemoMode || !geminiConfigured}
              onSubmitLost={handleSubmitLost}
              onSubmitFound={handleSubmitFound}
              onSwitchMode={(m) => setActiveTab(m === 'lost' ? 'report-lost' : 'report-found')}
            />
          )}

          {activeTab === 'investigate' && (
            <InvestigationCenterView
              lostItems={lostItems}
              foundItems={foundItems}
              initialAgents={agentLogs}
              authToken={authToken}
              forceDemoMode={forceDemoMode || !geminiConfigured}
              onInvestigationComplete={handleInvestigationComplete}
              onInspectMatch={(matchId) => {
                setSelectedMatchId(matchId);
                setActiveTab('matches');
              }}
            />
          )}

          {activeTab === 'matches' && (
            <MatchAndVerifyView
              matches={matches}
              lostItems={lostItems}
              foundItems={foundItems}
              verifications={verifications}
              recoveries={recoveries}
              selectedMatchId={selectedMatchId}
              authToken={authToken}
              forceDemoMode={forceDemoMode || !geminiConfigured}
              onStartVerification={handleStartVerification}
              onSubmitVerificationAnswers={handleSubmitVerificationAnswers}
            />
          )}

          {activeTab === 'map' && (
            <CampusMapView lostItems={lostItems} foundItems={foundItems} />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onMarkRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllRead}
              onInspectMatch={(matchId) => {
                setSelectedMatchId(matchId);
                setActiveTab('matches');
              }}
            />
          )}

          {activeTab === 'admin' && (
            <AdminPanelView
              currentUser={currentUser}
              lostItems={lostItems}
              foundItems={foundItems}
              matches={matches}
              verifications={verifications}
              recoveries={recoveries}
              agentLogs={agentLogs}
              onApproveVerification={handleApproveVerification}
              onRejectVerification={handleRejectVerification}
              onMarkCollected={handleMarkCollected}
              onFlagReport={handleFlagReport}
            />
          )}
        </main>
      </div>
    </ErrorBoundary>
  );
}
