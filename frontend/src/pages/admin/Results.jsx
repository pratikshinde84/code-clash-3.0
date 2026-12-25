import React, { useEffect, useState } from 'react';
import { Download, Eye, Trophy, ArrowUpDown } from 'lucide-react';
import api, { API_URL } from '../../api/client';
import { TableSkeleton } from '../../components/Skeleton.jsx';

const fmtTime = (sec) => `${Math.floor(sec / 60)}m ${sec % 60}s`;

function DetailModal({ attemptId, onClose }) {
  const [detail, setDetail] = useState(null);
  useEffect(() => {
    api.get(`/admin/attempts/${attemptId}`).then(({ data }) => setDetail(data)).catch(() => {});
  }, [attemptId]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 md:p-10">
      <div className="cc-card w-full max-w-3xl p-6">
        {!detail ? (
          <p className="text-sm text-slate-400">Loading responses…</p>
        ) : (
          <>
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold">{detail.attempt.name} — {detail.attempt.eventName}</h3>
                <p className="text-xs text-slate-500">
                  {detail.attempt.participantId} • Score {detail.attempt.score ?? 0}/{detail.responses.length * 10} • Status {detail.attempt.status.replace(/_/g, ' ')}
                </p>
              </div>
              <button className="cc-btn-ghost !py-1.5 !px-3 text-xs" onClick={onClose}>Close</button>
            </div>

            <div className="space-y-3">
              {detail.responses.map((r) => (
                <div key={r.order} className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold">Q{r.order}</span>
                    <span className={`cc-badge ${r.isCorrect ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                      {r.isCorrect ? 'correct' : 'incorrect'}
                    </span>
                  </div>
                  {r.type === 'MCQ' ? (
                    <p className="mt-2 text-sm text-slate-300">{r.text}</p>
                  ) : (
                    r.imageUrl && <img src={`${API_URL.replace('/api', '')}${r.imageUrl}`} alt={`Q${r.order}`} className="mt-2 max-h-40 rounded-lg" />
                  )}
                  <div className="mt-2 grid gap-2 text-sm md:grid-cols-2">
                    <div className="rounded-lg bg-black/40 p-2">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">Participant answer</div>
                      <div className="font-mono">{r.participantAnswer || <span className="text-slate-500">unanswered</span>}</div>
                    </div>
                    <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-2">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">Correct answer</div>
                      <div className="font-mono text-emerald-200">{r.correctAnswer || '—'}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {detail.violations.length > 0 && (
              <div className="mt-5">
                <h4 className="text-sm font-semibold text-amber-300">Suspicious activity log ({detail.violations.length})</h4>
                <ul className="mt-2 space-y-1 text-xs text-slate-400">
                  {detail.violations.map((v, i) => (
                    <li key={i}>• {new Date(v.createdAt).toLocaleTimeString()} — {v.type.replace(/_/g, ' ')} {v.details ? `(${v.details})` : ''}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function Results() {
  const [tab, setTab] = useState('OUTPUT');
  const [data, setData] = useState(null);
  const [sort, setSort] = useState({ key: 'rank', asc: true });
  const [detailId, setDetailId] = useState(null);
  const [only, setOnly] = useState('ALL'); // ALL | SUBMITTED | AUTO

  useEffect(() => {
    api.get('/admin/results', { params: { event: tab } }).then(({ data: d }) => setData(d)).catch(() => {});
  }, [tab]);

  async function exportCsv() {
    const res = await api.get('/admin/results/export', { params: { event: tab }, responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `code-clash-${tab.toLowerCase()}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!data) {
    return (
      <div className="cc-fade-in space-y-4">
        <div className="cc-skeleton h-9 w-72" />
        <TableSkeleton rows={7} cols={9} />
      </div>
    );
  }

  let rows = data.rows;
  if (only === 'SUBMITTED') rows = rows.filter((r) => r.status === 'SUBMITTED');
  if (only === 'AUTO') rows = rows.filter((r) => r.status !== 'SUBMITTED');

  const sorted = [...rows].sort((a, b) => {
    const dir = sort.asc ? 1 : -1;
    const av = a[sort.key];
    const bv = b[sort.key];
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
    return String(av ?? '').localeCompare(String(bv ?? '')) * dir;
  });

  const th = (key, label) => (
    <th
      className="cursor-pointer px-3 py-3 hover:text-slate-200"
      onClick={() => setSort((s) => ({ key, asc: s.key === key ? !s.asc : true }))}
    >
      <span className="inline-flex items-center gap-1">{label} <ArrowUpDown size={11} /></span>
    </th>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Results & Leaderboard</h1>
          <p className="mt-1 text-sm text-slate-400">Ranked by highest score, then lowest completion time. Click a row to view full responses.</p>
        </div>
        <button className="cc-btn-primary" onClick={exportCsv}>
          <Download size={15} /> Export CSV
        </button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {[
          { k: 'OUTPUT', label: 'Guess the Output' },
          { k: 'QUIZ', label: 'Quiz Competition' },
        ].map((t) => (
          <button
            key={t.k}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === t.k ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white' : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'}`}
            onClick={() => setTab(t.k)}
          >
            {t.label}
          </button>
        ))}
        <select className="cc-input ml-auto w-56" value={only} onChange={(e) => setOnly(e.target.value)}>
          <option value="ALL">All submissions</option>
          <option value="SUBMITTED">Participant submitted only</option>
          <option value="AUTO">Auto / admin-ended only</option>
        </select>
      </div>

      <div className="cc-card mt-4 overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-slate-400">
              {th('rank', 'Rank')}
              {th('name', 'Participant')}
              {th('participantId', 'ID')}
              {tab === 'OUTPUT' ? (
                <>
                  <th className="px-3 py-3">Q1</th><th className="px-3 py-3">Q2</th><th className="px-3 py-3">Q3</th><th className="px-3 py-3">Q4</th><th className="px-3 py-3">Q5</th>
                  {th('correctCount', 'Correct')}
                </>
              ) : (
                <>
                  {th('totalQuestions', 'Total Qs')}{th('correctCount', 'Correct')}{th('wrongCount', 'Incorrect')}{th('unansweredCount', 'Unanswered')}
                </>
              )}
              {th('score', 'Score')}
              {th('timeTakenSec', 'Time')}
              {th('status', 'Status')}
              <th className="px-3 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.attemptId} className="cursor-pointer border-b border-white/5 hover:bg-white/5" onClick={() => setDetailId(r.attemptId)}>
                <td className="px-3 py-3">
                  <span className={`cc-badge ${r.rank === 1 ? 'bg-amber-400/20 text-amber-300' : r.rank <= 3 ? 'bg-slate-300/10 text-slate-200' : 'bg-white/5 text-slate-400'}`}>
                    {r.rank === 1 && <Trophy size={11} className="mr-1 inline" />}#{r.rank}
                  </span>
                </td>
                <td className="px-3 py-3 font-medium">{r.name}</td>
                <td className="px-3 py-3 font-mono text-xs text-violet-300">{r.participantId}</td>
                {tab === 'OUTPUT'
                  ? [0, 1, 2, 3, 4].map((qi) => (
                      <td key={qi} className="px-3 py-3">
                        {r.answers[qi] ? (
                          <span className={`font-mono text-xs ${r.correctFlags[qi] ? 'text-emerald-300' : 'text-rose-300'}`} title={r.answers[qi]}>
                            {r.answers[qi].length > 12 ? `${r.answers[qi].slice(0, 12)}…` : r.answers[qi]} {r.correctFlags[qi] ? '✓' : '✗'}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-600">—</span>
                        )}
                      </td>
                    ))
                  : [
                      <td key="t" className="px-3 py-3">{r.totalQuestions}</td>,
                      <td key="c" className="px-3 py-3 text-emerald-300">{r.correctCount}</td>,
                      <td key="w" className="px-3 py-3 text-rose-300">{r.wrongCount}</td>,
                      <td key="u" className="px-3 py-3 text-slate-400">{r.unansweredCount}</td>,
                    ]}
                <td className="px-3 py-3 font-semibold text-emerald-300">{tab === 'OUTPUT' ? `${r.correctCount}/${r.totalQuestions}` : ''}</td>
                <td className="px-3 py-3 font-bold text-amber-300">{r.score}/{r.totalQuestions * 10}</td>
                <td className="px-3 py-3 text-slate-400">{fmtTime(r.timeTakenSec)}</td>
                <td className="px-3 py-3 text-xs text-slate-400">{r.status.replace(/_/g, ' ')}</td>
                <td className="px-3 py-3"><Eye size={14} className="text-slate-500" /></td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr>
                <td colSpan="12" className="px-4 py-10 text-center text-slate-500">No completed attempts yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {detailId && <DetailModal attemptId={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
}
