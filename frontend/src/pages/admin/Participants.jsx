import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import api from '../../api/client';
import { TableSkeleton } from '../../components/Skeleton.jsx';

const STATUS_CLS = {
  REGISTERED: 'bg-slate-500/20 text-slate-300',
  IN_PROGRESS: 'bg-emerald-500/20 text-emerald-300',
  PAUSED: 'bg-amber-500/20 text-amber-300',
  SUBMITTED: 'bg-blue-500/20 text-blue-300',
  AUTO_SUBMITTED: 'bg-violet-500/20 text-violet-300',
  ADMIN_ENDED: 'bg-rose-500/20 text-rose-300',
};

const fmt = (v) => (v ? new Date(v).toLocaleString() : '—');

export default function Participants() {
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState('');
  const [event, setEvent] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      api
        .get('/admin/participants', { params: { search, event, status } })
        .then(({ data }) => setRows(data.rows))
        .catch(() => setRows([]));
    }, 300);
    return () => clearTimeout(t);
  }, [search, event, status]);

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Participant Management</h1>
      <p className="mb-6 mt-1 text-sm text-slate-400">Every registered participant and their assessment activity.</p>

      <div className="cc-card mb-5 flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search size={15} className="absolute left-3.5 top-3 text-slate-500" />
          <input className="cc-input pl-10" placeholder="Search by name…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="cc-input w-48" value={event} onChange={(e) => setEvent(e.target.value)}>
          <option value="">All events</option>
          <option value="OUTPUT">Guess the Output</option>
          <option value="QUIZ">Quiz Competition</option>
        </select>
        <select className="cc-input w-52" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="REGISTERED">Registered</option>
          <option value="IN_PROGRESS_ANY">In progress / paused</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="AUTO_SUBMITTED">Auto submitted</option>
          <option value="ADMIN_ENDED">Admin ended</option>
        </select>
      </div>

      {rows === null ? (
        <TableSkeleton rows={6} cols={9} />
      ) : (
        <div className="cc-card overflow-x-auto cc-fade-in">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">Participant ID</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Login Time</th>
              <th className="px-4 py-3">Assessment</th>
              <th className="px-4 py-3">Start Time</th>
              <th className="px-4 py-3">Submission Time</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Violations</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r.participantId}-${r.attemptId ?? 'reg'}-${i}`} className="border-b border-white/5 hover:bg-white/5">
                <td className="px-4 py-3 font-mono text-xs text-violet-300">{r.participantId}</td>
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3 text-slate-400">{fmt(r.loginTime)}</td>
                <td className="px-4 py-3 text-slate-400">{r.assessmentName || '—'}</td>
                <td className="px-4 py-3 text-slate-400">{fmt(r.startTime)}</td>
                <td className="px-4 py-3 text-slate-400">{fmt(r.submissionTime)}</td>
                <td className="px-4 py-3">
                  <span className={`cc-badge ${STATUS_CLS[r.status] || STATUS_CLS.REGISTERED}`}>{r.status.replace(/_/g, ' ')}</span>
                </td>
                <td className="px-4 py-3 font-semibold">{r.score ?? '—'}</td>
                <td className="px-4 py-3">{r.violationsCount > 0 ? <span className="text-amber-300">{r.violationsCount}</span> : '0'}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan="9" className="px-4 py-10 text-center text-slate-500">No participants match these filters.</td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      )}
    </div>
  );
}