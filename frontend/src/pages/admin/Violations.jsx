import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import api from '../../api/client';

const TYPE_CLS = {
  TAB_SWITCH: 'bg-amber-500/20 text-amber-300',
  WINDOW_BLUR: 'bg-amber-500/20 text-amber-300',
  PAGE_REFRESH: 'bg-blue-500/20 text-blue-300',
  COPY_PASTE_ATTEMPT: 'bg-rose-500/20 text-rose-300',
  RIGHT_CLICK: 'bg-rose-500/20 text-rose-300',
};

export default function Violations() {
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    api.get('/admin/violations').then(({ data }) => setLogs(data.logs)).catch(() => {});
    const t = setInterval(() => api.get('/admin/violations').then(({ data }) => setLogs(data.logs)).catch(() => {}), 10000);
    return () => clearInterval(t);
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Suspicious Activity Log</h1>
      <p className="mb-2 mt-1 text-sm text-slate-400">
        Browser-reported deterrent signals: tab switches, focus loss, blocked copy/paste attempts and page refreshes.
      </p>
      <p className="mb-6 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
        <ShieldAlert size={14} /> These entries indicate suspicious activity, not proof of cheating. Browser JavaScript cannot detect
        malware, external screenshots or developer tools, and determined participants can bypass client-side detection.
      </p>

      <div className="cc-card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Participant</th>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Event</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-white/5 hover:bg-white/5">
                <td className="px-4 py-3 text-slate-400">{new Date(l.createdAt).toLocaleString()}</td>
                <td className="px-4 py-3 font-medium">{l.participant}</td>
                <td className="px-4 py-3 font-mono text-xs text-violet-300">{l.participantId}</td>
                <td className="px-4 py-3 text-slate-400">{l.event}</td>
                <td className="px-4 py-3">
                  <span className={`cc-badge ${TYPE_CLS[l.type] || 'bg-white/10 text-slate-300'}`}>{l.type.replace(/_/g, ' ')}</span>
                </td>
                <td className="px-4 py-3 text-slate-400">{l.details || '—'}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr><td colSpan="6" className="px-4 py-10 text-center text-slate-500">No suspicious activity recorded yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
