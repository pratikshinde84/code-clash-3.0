import React, { useEffect, useState } from 'react';
import { Play, Pause, StopCircle, RefreshCw, Radio, SendHorizonal } from 'lucide-react';
import api, { errorMessage } from '../../api/client';
import { StatSkeleton, TableSkeleton } from '../../components/Skeleton.jsx';

const fmtRem = (ms) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

export default function Controls() {
  const [events, setEvents] = useState(null);
  const [live, setLive] = useState(null);
  const [msg, setMsg] = useState('');

  async function load() {
    const [e, l] = await Promise.all([api.get('/admin/events'), api.get('/admin/live')]);
    setEvents(e.data);
    setLive(l.data);
  }
  useEffect(() => {
    load().catch(() => {});
    const t = setInterval(() => load().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, []);

  async function act(fn, okMsg) {
    setMsg('');
    try {
      await fn();
      await load();
      setMsg(okMsg);
    } catch (err) {
      setMsg(errorMessage(err));
    }
  }

  if (!events) {
    return (
      <div className="cc-fade-in space-y-6">
        <div className="cc-skeleton h-9 w-64" />
        <div className="grid gap-5 lg:grid-cols-2">
          <StatSkeleton />
          <StatSkeleton />
        </div>
        <TableSkeleton rows={4} cols={7} />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Assessment Controls</h1>
      <p className="mb-6 mt-1 text-sm text-slate-400">Start, pause, resume and end assessments. Live participants update every 5 seconds plus Socket.IO events.</p>

      {msg && <div className="mb-4 rounded-xl border border-violet-500/30 bg-violet-600/10 px-4 py-2.5 text-sm text-violet-200">{msg}</div>}

      <div className="grid gap-5 lg:grid-cols-2">
        {events.events.map((e) => (
          <div key={e.key} className="cc-card p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{e.name}</h3>
              <span className={`cc-badge ${e.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-300'}`}>{e.status}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {(e.status === 'READY' || e.status === 'ENDED') && (
                <button className="cc-btn-primary" onClick={() => act(() => api.post(`/admin/events/${e.key}/start`), 'Assessment started.')}>
                  <Play size={15} /> Start Assessment
                </button>
              )}
              {e.status === 'ACTIVE' && (
                <button className="cc-btn-ghost" onClick={() => act(() => api.post(`/admin/events/${e.key}/pause`), 'Assessment paused for everyone.')}>
                  <Pause size={15} /> Pause Assessment
                </button>
              )}
              {e.status === 'PAUSED' && (
                <button className="cc-btn-primary" onClick={() => act(() => api.post(`/admin/events/${e.key}/resume`), 'Assessment resumed.')}>
                  <RefreshCw size={15} /> Resume Assessment
                </button>
              )}
              {(e.status === 'ACTIVE' || e.status === 'PAUSED') && (
                <button className="cc-btn-danger" onClick={() => act(() => api.post(`/admin/events/${e.key}/end`), 'Assessment ended. Open attempts auto-submitted and marked admin-ended.')}>
                  <StopCircle size={15} /> End Assessment
                </button>
              )}
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Ending an assessment immediately blocks submissions, auto-submits saved answers, and marks unfinished attempts as admin-ended.
            </p>
          </div>
        ))}
      </div>

      <h2 className="mt-8 mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-400">
        <Radio size={15} className="text-emerald-400" /> Live participants ({live?.live.length ?? 0})
      </h2>
      <div className="cc-card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">Participant</th>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Event</th>
              <th className="px-4 py-3">Started</th>
              <th className="px-4 py-3">Time left</th>
              <th className="px-4 py-3">State</th>
              <th className="px-4 py-3">Violations</th>
            </tr>
          </thead>
          <tbody>
            {(live?.live || []).map((a) => (
              <tr key={a.attemptId} className="border-b border-white/5 hover:bg-white/5">
                <td className="px-4 py-3 font-medium">{a.participant}</td>
                <td className="px-4 py-3 font-mono text-xs text-violet-300">{a.participantId}</td>
                <td className="px-4 py-3 text-slate-400">{a.event}</td>
                <td className="px-4 py-3 text-slate-400">{new Date(a.startTime).toLocaleTimeString()}</td>
                <td className="px-4 py-3 font-mono">{fmtRem(a.remainingMs)}</td>
                <td className="px-4 py-3">
                  <span className={`cc-badge ${a.status === 'PAUSED' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}`}>{a.status}</span>
                </td>
                <td className="px-4 py-3">{a.violationsCount > 0 ? <span className="text-amber-300">{a.violationsCount}</span> : '0'}</td>
              </tr>
            ))}
            {(live?.live || []).length === 0 && (
              <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-500">No participants are attempting right now.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-400">
        <SendHorizonal size={15} className="text-blue-300" /> Recent submissions
      </h2>
      <div className="cc-card overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">Participant</th>
              <th className="px-4 py-3">Event</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Submitted at</th>
            </tr>
          </thead>
          <tbody>
            {(live?.recentSubmissions || []).map((s) => (
              <tr key={s.attemptId} className="border-b border-white/5 hover:bg-white/5">
                <td className="px-4 py-3 font-medium">{s.participant}</td>
                <td className="px-4 py-3 text-slate-400">{s.event}</td>
                <td className="px-4 py-3 font-semibold text-amber-300">{s.score ?? '—'}</td>
                <td className="px-4 py-3 text-xs text-slate-400">{s.status.replace(/_/g, ' ')}</td>
                <td className="px-4 py-3 text-slate-400">{s.submissionTime ? new Date(s.submissionTime).toLocaleString() : '—'}</td>
              </tr>
            ))}
            {(live?.recentSubmissions || []).length === 0 && (
              <tr><td colSpan="5" className="px-4 py-8 text-center text-slate-500">No submissions yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
