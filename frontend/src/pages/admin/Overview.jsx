import React, { useEffect, useState } from 'react';
import { Users, FileStack, Radio, CheckCircle2, BarChart3, Crown, CalendarRange } from 'lucide-react';
import api from '../../api/client';
import { StatSkeleton, TableSkeleton } from '../../components/Skeleton.jsx';

const STATUS_CLS = {
  ACTIVE: 'bg-emerald-500/20 text-emerald-300',
  PAUSED: 'bg-amber-500/20 text-amber-300',
  READY: 'bg-blue-500/20 text-blue-300',
  DISABLED: 'bg-slate-500/20 text-slate-300',
  ENDED: 'bg-rose-500/20 text-rose-300',
};

export default function Overview() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/admin/overview').then(({ data }) => setStats(data)).catch(() => {});
    const t = setInterval(() => api.get('/admin/overview').then(({ data }) => setStats(data)).catch(() => {}), 15000);
    return () => clearInterval(t);
  }, []);

  if (!stats) {
    return (
      <div className="cc-fade-in space-y-6">
        <div className="cc-skeleton h-9 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <StatSkeleton key={i} />
          ))}
        </div>
        <TableSkeleton rows={2} cols={4} />
      </div>
    );
  }

  const cards = [
    { label: 'Registered Participants', value: stats.totalParticipants, icon: Users, tint: 'text-blue-300' },
    { label: 'Assessment Attempts', value: stats.totalAttempts, icon: FileStack, tint: 'text-violet-300' },
    { label: 'Active Participants', value: stats.activeParticipants, icon: Radio, tint: 'text-emerald-300' },
    { label: 'Completed Assessments', value: stats.completedAssessments, icon: CheckCircle2, tint: 'text-amber-300' },
    { label: 'Average Score', value: stats.averageScore, icon: BarChart3, tint: 'text-blue-300' },
    { label: 'Highest Score', value: stats.highestScore, icon: Crown, tint: 'text-amber-300' },
  ];

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Dashboard Overview</h1>
      <p className="mb-6 mt-1 text-sm text-slate-400">Live competition statistics across both events.</p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="cc-card p-5 transition-transform hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <div className="text-xs uppercase tracking-wider text-slate-400">{c.label}</div>
              <c.icon size={18} className={c.tint} />
            </div>
            <div className="mt-3 text-3xl font-extrabold tabular-nums">{c.value}</div>
          </div>
        ))}
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">Event status</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {stats.events.map((e) => (
          <div key={e.key} className="cc-card flex items-center justify-between p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 border border-white/10">
                <CalendarRange size={17} className="text-violet-300" />
              </div>
              <div>
                <div className="font-semibold">{e.name}</div>
                <div className="text-xs text-slate-500">{e.durationMinutes} min duration</div>
              </div>
            </div>
            <span className={`cc-badge ${STATUS_CLS[e.status] || STATUS_CLS.DISABLED}`}>{e.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
