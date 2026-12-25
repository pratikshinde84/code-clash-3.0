import React, { useEffect, useState } from 'react';
import { KeyRound, Save, Play, Pause, StopCircle, Power, RefreshCw } from 'lucide-react';
import api, { errorMessage } from '../../api/client';

const ACTIONS = {
  READY: ['start'],
  ACTIVE: ['pause', 'end'],
  PAUSED: ['resume', 'end'],
  ENDED: ['start'],
  DISABLED: [],
};

export default function EventManagement() {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const [pw, setPw] = useState({ OUTPUT: '', QUIZ: '' });
  const [durations, setDurations] = useState({ OUTPUT: 20, QUIZ: 20 });

  async function load() {
    const { data: d } = await api.get('/admin/events');
    setData(d);
    setDurations({
      OUTPUT: d.events.find((e) => e.key === 'OUTPUT').durationMinutes,
      QUIZ: d.events.find((e) => e.key === 'QUIZ').durationMinutes,
    });
  }
  useEffect(() => {
    load().catch(() => {});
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

  if (!data) return <p className="text-sm text-slate-400">Loading events…</p>;

  const enabled = (key) => data.events.find((e) => e.key === key).status !== 'DISABLED';

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Event Management</h1>
      <p className="mb-6 mt-1 text-sm text-slate-400">Enable events, configure durations and passwords, and control availability.</p>

      {msg && <div className="mb-4 rounded-xl border border-violet-500/30 bg-violet-600/10 px-4 py-2.5 text-sm text-violet-200">{msg}</div>}

      <div className="mb-6 cc-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <div className="font-semibold">Participant Access</div>
          <p className="text-xs text-slate-500">When disabled, new participant logins are rejected. Existing attempts are unaffected.</p>
        </div>
        <button
          className={data.participantAccessEnabled ? 'cc-btn-danger' : 'cc-btn-primary'}
          onClick={() => act(() => api.post('/admin/settings/access', { enabled: !data.participantAccessEnabled }), 'Participant access updated.')}
        >
          <Power size={16} /> {data.participantAccessEnabled ? 'Disable Access' : 'Enable Access'}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {data.events.map((e) => {
          const actions = ACTIONS[e.status] || [];
          return (
            <div key={e.key} className="cc-card p-6">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold">{e.name}</h3>
                  <p className="mt-1 text-sm text-slate-400">{e.description}</p>
                </div>
                <span className="cc-badge bg-white/10 text-slate-200">{e.status}</span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-xs text-slate-500">Questions configured</div>
                  <div className="mt-0.5 text-lg font-bold">{e.questionCount}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-xs text-slate-500">Password set</div>
                  <div className="mt-0.5 text-lg font-bold">{e.hasPassword ? 'Yes' : '—'}</div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-end gap-3">
                <div>
                  <label className="cc-label">Duration (minutes)</label>
                  <input
                    type="number"
                    min="1"
                    max="180"
                    className="cc-input w-32"
                    value={durations[e.key]}
                    onChange={(ev) => setDurations((d) => ({ ...d, [e.key]: Number(ev.target.value) }))}
                  />
                </div>
                <button
                  className="cc-btn-ghost"
                  onClick={() => act(() => api.patch(`/admin/events/${e.key}`, { durationMinutes: durations[e.key] }), 'Duration saved.')}
                >
                  <Save size={15} /> Save
                </button>
                <button
                  className={enabled(e.key) ? 'cc-btn-danger' : 'cc-btn-primary'}
                  onClick={() =>
                    act(
                      () => api.patch(`/admin/events/${e.key}`, { enabled: !enabled(e.key) }),
                      enabled(e.key) ? 'Event disabled.' : 'Event enabled.'
                    )
                  }
                >
                  <Power size={15} /> {enabled(e.key) ? 'Disable Event' : 'Enable Event'}
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {actions.includes('start') && (
                  <button className="cc-btn-primary" onClick={() => act(() => api.post(`/admin/events/${e.key}/start`), 'Event started.')}>
                    <Play size={15} /> Start Event
                  </button>
                )}
                {actions.includes('pause') && (
                  <button className="cc-btn-ghost" onClick={() => act(() => api.post(`/admin/events/${e.key}/pause`), 'Event paused.')}>
                    <Pause size={15} /> Pause
                  </button>
                )}
                {actions.includes('resume') && (
                  <button className="cc-btn-primary" onClick={() => act(() => api.post(`/admin/events/${e.key}/resume`), 'Event resumed.')}>
                    <RefreshCw size={15} /> Resume
                  </button>
                )}
                {actions.includes('end') && (
                  <button className="cc-btn-danger" onClick={() => act(() => api.post(`/admin/events/${e.key}/end`), 'Event ended; open attempts were auto-submitted.')}>
                    <StopCircle size={15} /> End Event
                  </button>
                )}
              </div>

              <div className="mt-5 border-t border-white/10 pt-4">
                <label className="cc-label flex items-center gap-1.5"><KeyRound size={14} /> Set event password</label>
                <div className="flex gap-2">
                  <input
                    className="cc-input"
                    type="text"
                    placeholder="New password (min 4 chars)"
                    value={pw[e.key]}
                    onChange={(ev) => setPw((p) => ({ ...p, [e.key]: ev.target.value }))}
                  />
                  <button
                    className="cc-btn-ghost shrink-0"
                    disabled={pw[e.key].length < 4}
                    onClick={() =>
                      act(async () => {
                        await api.post(`/admin/events/${e.key}/password`, { password: pw[e.key] });
                        setPw((p) => ({ ...p, [e.key]: '' }));
                      }, 'Event password updated.')
                    }
                  >
                    Update
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">Passwords are hashed with bcrypt on the server and never exposed to participants.</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
