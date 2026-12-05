import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderLock, Share2, Users, Activity, Upload, ArrowRight, RefreshCw } from 'lucide-react';
import { api, AuditLogEntry, OwnedDocument, SharedDocument } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface DateWindowInfo {
  preset: string;
  timeZone: string;
  dateLabel: string | null;
}

function getMsUntilNextMidnight(timeZone: string): number {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);

  const tomorrowRefUtc = new Date(Date.UTC(year, month - 1, day + 1, 0, 0, 2, 0));
  const tzStr = tomorrowRefUtc.toLocaleString('en-US', { timeZone, hour12: false });
  const utcStr = tomorrowRefUtc.toLocaleString('en-US', { timeZone: 'UTC', hour12: false });
  const offsetMs = new Date(tzStr).getTime() - new Date(utcStr).getTime();
  const nextMidnightUtc = tomorrowRefUtc.getTime() - offsetMs;

  return Math.max(1000, nextMidnightUtc - now.getTime());
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [shared, setShared] = useState<SharedDocument[]>([]);
  const [recentAudit, setRecentAudit] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [recentSearch, setRecentSearch] = useState('');
  const [recentCategory, setRecentCategory] = useState('all');
  const [datePreset, setDatePreset] = useState<'today' | 'yesterday' | '7d' | '30d' | 'all'>('today');
  const [timeZone, setTimeZone] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('tv_timezone') ||
        Intl.DateTimeFormat().resolvedOptions().timeZone ||
        'Asia/Kolkata'
      );
    } catch {
      return 'Asia/Kolkata';
    }
  });
  const [dateWindow, setDateWindow] = useState<DateWindowInfo | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        limit: '15',
        category: recentCategory,
        datePreset,
        timezone: timeZone,
      });
      if (recentSearch.trim()) {
        params.set('search', recentSearch.trim());
      }
      const [docs, audit] = await Promise.all([
        api<{ owned: OwnedDocument[]; shared: SharedDocument[] }>('/api/documents'),
        api<{ logs: AuditLogEntry[]; dateWindow?: DateWindowInfo }>(
          `/api/audit?${params.toString()}`
        ),
      ]);
      setOwned(docs.owned);
      setShared(docs.shared);
      setRecentAudit(audit.logs);
      if (audit.dateWindow) {
        setDateWindow(audit.dateWindow);
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, [recentCategory, recentSearch, datePreset, timeZone]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Automatic midnight refresh in configured timezone
  useEffect(() => {
    const ms = getMsUntilNextMidnight(timeZone);
    const timer = setTimeout(() => {
      loadDashboard();
    }, ms);
    return () => clearTimeout(timer);
  }, [timeZone, loadDashboard, dateWindow?.dateLabel]);

  // Refresh when returning to an inactive tab or window focus
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        loadDashboard();
      }
    };
    const onFocus = () => loadDashboard();

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadDashboard]);

  // Reasonable 60s background poll while tab is visible
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadDashboard();
      }
    }, 60_000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  const handleTimezoneChange = (tz: string) => {
    setTimeZone(tz);
    try {
      localStorage.setItem('tv_timezone', tz);
    } catch {
      // ignore
    }
  };

  const sharedByMeCount = owned.filter((d) => d.share_count > 0).length;
  const activeGrantsCount = owned.reduce((acc, d) => acc + d.share_count, 0);

  const stats = [
    { label: 'Uploaded Documents', value: owned.length, icon: FolderLock, to: '/documents' },
    { label: 'Shared With Others', value: sharedByMeCount, icon: Users, to: '/documents' },
    { label: 'Shared With Me', value: shared.length, icon: Share2, to: '/shared' },
    { label: 'Active Permissions', value: activeGrantsCount, icon: Activity, to: '/audit' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Welcome back, {user?.name}</h1>
          <p className="text-sm text-slate-400">
            Real-time overview of your private vault, shared access, and daily activity.
          </p>
        </div>
        <Link
          to="/documents"
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg"
        >
          <Upload className="w-4 h-4" />
          Upload Document
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(({ label, value, icon: Icon, to }) => (
          <Link
            key={label}
            to={to}
            className="bg-slate-900 border border-slate-800 hover:border-slate-700 p-5 flex items-center justify-between transition"
          >
            <div>
              <p className="text-xs text-slate-400">{label}</p>
              <p className="text-2xl font-bold text-white mt-1">{loading ? '—' : value}</p>
            </div>
            <div className="w-10 h-10 bg-slate-800 flex items-center justify-center text-cyan-400">
              <Icon className="w-5 h-5" />
            </div>
          </Link>
        ))}
      </div>

      <div className="bg-slate-900 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-white">Recent Activity</h2>
              {dateWindow?.dateLabel && (
                <span className="tv-mono px-2 py-0.5 text-[10px] uppercase bg-slate-800 text-cyan-300">
                  {dateWindow.preset === 'today' ? 'Today' : 'Yesterday'} &middot;{' '}
                  {dateWindow.dateLabel} ({dateWindow.timeZone})
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Automatically resets at midnight ({timeZone}) while preserving all historical audit
              records.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
            <select
              value={datePreset}
              onChange={(e) =>
                setDatePreset(e.target.value as 'today' | 'yesterday' | '7d' | '30d' | 'all')
              }
              aria-label="Activity date range"
              className="bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white w-full sm:w-auto"
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="all">All History</option>
            </select>

            <select
              value={timeZone}
              onChange={(e) => handleTimezoneChange(e.target.value)}
              aria-label="Timezone"
              className="bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white w-full sm:w-auto"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/London">Europe/London</option>
              <option value="Asia/Singapore">Asia/Singapore</option>
            </select>

            <select
              value={recentCategory}
              onChange={(e) => setRecentCategory(e.target.value)}
              className="bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white w-full sm:w-auto"
            >
              <option value="all">All Events</option>
              <option value="uploads">Uploads</option>
              <option value="shares">Shares</option>
              <option value="views">Views</option>
              <option value="downloads">Downloads</option>
              <option value="revocations">Revocations</option>
              <option value="expiry">Expiry</option>
              <option value="denied">Denied</option>
            </select>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="search"
                value={recentSearch}
                onChange={(e) => setRecentSearch(e.target.value)}
                placeholder="Search activity..."
                className="bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white flex-1 sm:w-40"
              />

              <button
                type="button"
                onClick={() => loadDashboard()}
                title="Refresh activity"
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <Link
              to="/audit"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:underline sm:ml-1"
            >
              Full Audit Trail <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {recentAudit.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No activity recorded for this time window. Older records remain available via Yesterday,
            Last 7 Days, or Full Audit Trail.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {recentAudit.map((entry) => (
              <div
                key={entry.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className={`px-2 py-0.5 font-semibold uppercase ${
                      entry.result === 'DENIED'
                        ? 'bg-red-500/15 text-red-300'
                        : 'bg-slate-800 text-slate-200'
                    }`}
                  >
                    {entry.action}
                  </span>
                  <span
                    className={
                      entry.result === 'DENIED'
                        ? 'text-red-300 font-semibold'
                        : 'text-emerald-300'
                    }
                  >
                    {entry.result || 'SUCCESS'}
                  </span>
                  {entry.document_id ? (
                    <Link
                      to={`/documents/${entry.document_id}/history`}
                      className="text-cyan-300 hover:underline truncate"
                    >
                      {entry.document_title || entry.document_id}
                    </Link>
                  ) : (
                    <span className="text-slate-200 truncate">Account event</span>
                  )}
                  <span className="text-slate-400 truncate">by {entry.actor_email || 'system'}</span>
                </div>
                <span className="text-slate-500 whitespace-nowrap">
                  {new Date(entry.timestamp).toLocaleString(undefined, { timeZone })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
