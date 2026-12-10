import React, { useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import type { NotificationCategory, NotificationRecord } from '../types/trace';

interface NotificationsViewProps {
  notifications: NotificationRecord[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onInspectMatch: (matchId: string) => void;
}

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  potential_match: 'Potential Match',
  verification_request: 'Verification Request',
  ownership_verified: 'Ownership Verified',
  admin_approval: 'Admin Approval',
  collection_pending: 'Collection Pending',
  item_recovered: 'Item Recovered',
};

export function NotificationsView({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onInspectMatch,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<'all' | NotificationCategory>('all');
  const unreadCount = notifications.filter((n) => !n.read).length;

  const filtered = notifications.filter((n) => filter === 'all' || n.category === filter);

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Notifications Center
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Automated alerts from the Notification and Recovery Agents ({unreadCount} unread).
          </p>
        </div>

        <button
          type="button"
          onClick={onMarkAllRead}
          disabled={unreadCount === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0C1428] border border-slate-700 hover:border-cyan-500/60 disabled:opacity-50 text-slate-200 rounded-lg transition-colors self-start cursor-pointer"
        >
          <CheckCheck className="w-4 h-4 text-cyan-400" />
          Mark All Read
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0C1428] border border-slate-800 rounded-lg">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            filter === 'all' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
          }`}
        >
          All ({notifications.length})
        </button>
        {(Object.keys(CATEGORY_LABELS) as NotificationCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filter === cat ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-xl bg-[#0C1428] border border-slate-800 text-center text-sm text-slate-400">
          No notifications in this category.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((notif) => (
            <div
              key={notif.id}
              className={`p-5 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                notif.read
                  ? 'bg-[#0C1428]/70 border-slate-800/80'
                  : 'bg-[#111B33] border-cyan-500/40'
              }`}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono">
                  <Bell className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-cyan-400">{CATEGORY_LABELS[notif.category]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {new Date(notif.createdAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {notif.isDemo && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-400">Demo Data</span>
                    </>
                  )}
                </div>
                <h2 className="text-sm font-semibold text-white">{notif.title}</h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {notif.message}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {notif.matchId && (
                  <button
                    type="button"
                    onClick={() => onInspectMatch(notif.matchId!)}
                    className="px-3.5 py-2 text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Open Case
                  </button>
                )}
                {!notif.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(notif.id)}
                    aria-label="Mark notification as read"
                    className="p-2 rounded-lg bg-[#060B18] border border-slate-700 hover:border-cyan-500 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
