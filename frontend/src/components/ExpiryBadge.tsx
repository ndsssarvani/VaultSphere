import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface ExpiryBadgeProps {
  expiresAt: string | null;
  expiryStatus?: 'ACTIVE' | 'EXPIRED';
}

export const ExpiryBadge: React.FC<ExpiryBadgeProps> = ({ expiresAt, expiryStatus }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (!expiresAt) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-400">
        No Expiry
      </span>
    );
  }

  const targetMs = new Date(expiresAt).getTime();
  const remainingMs = targetMs - now;

  if (expiryStatus === 'EXPIRED' || remainingMs <= 0) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-700 text-slate-300">
        EXPIRED
      </span>
    );
  }

  const totalMinutes = Math.floor(remainingMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let label = '';
  if (days > 0) {
    label = `Expires in ${days}d ${hours}h`;
  } else if (hours > 0) {
    label = `Expires in ${hours}h ${minutes}m`;
  } else {
    label = `Expires in ${Math.max(1, minutes)}m`;
  }

  const hoursLeft = remainingMs / (60 * 60 * 1000);
  const colorClass =
    hoursLeft > 24
      ? 'bg-emerald-500/15 text-emerald-300'
      : hoursLeft >= 1
      ? 'bg-amber-500/15 text-amber-300'
      : 'bg-red-500/15 text-red-300';

  return (
    <span
      title={`Expires on ${new Date(expiresAt).toLocaleString()}`}
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${colorClass}`}
    >
      <Clock className="w-3 h-3" />
      {label}
    </span>
  );
};
