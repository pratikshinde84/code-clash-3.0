import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrainCircuit, Code2, Clock, ListChecks, PlayCircle, RotateCcw, Lock, CheckCircle2 } from 'lucide-react';
import api, { errorMessage } from '../api/client';
import { CardSkeleton } from '../components/Skeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const STATUS_META = {
  DISABLED: { label: 'Not Enabled', cls: 'bg-slate-500/20 text-slate-300' },
  READY: { label: 'Starts Soon', cls: 'bg-amber-500/20 text-amber-300' },
  ACTIVE: { label: 'Live Now', cls: 'bg-emerald-500/20 text-emerald-300' },
  PAUSED: { label: 'Paused', cls: 'bg-amber-500/20 text-amber-300' },
  ENDED: { label: 'Ended', cls: 'bg-rose-500/20 text-rose-300' },
};

function EventCard({ event, resume, completed, onOpen }) {
  const meta = completed
    ? { label: 'Completed', cls: 'bg-blue-500/20 text-blue-300' }
    : STATUS_META[event.status] || STATUS_META.DISABLED;
  const live = event.status === 'ACTIVE' && !completed;
  const isOutput = event.key === 'OUTPUT';
  const Icon = isOutput ? Code2 : BrainCircuit;
  const inProgress = !completed && resume[event.key];

  return (
    <div className="cc-card group p-6 transition-all duration-300 hover:-translate-y-1 hover:border-violet-500/40">
      <div className="flex items-start justify-between">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-500/30">
          <Icon className="text-violet-300" />
        </div>
        <span className={`cc-badge ${meta.cls}`}>{meta.label}</span>
      </div>
      <h3 className="mt-4 text-lg font-bold">{event.name}</h3>
      <p className="mt-2 min-h-[3rem] text-sm leading-relaxed text-slate-400">{event.description}</p>
      <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1.5 border border-white/10">
          <ListChecks size={13} className="text-blue-300" /> {event.questionCount} questions
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1.5 border border-white/10">
          <Clock size={13} className="text-blue-300" /> {event.durationMinutes} minutes
        </span>
        {isOutput && (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1.5 border border-white/10">
            <Lock size={13} className="text-violet-300" /> password protected
          </span>
        )}
      </div>
      <button
        className={inProgress ? 'cc-btn-ghost mt-6 w-full' : 'cc-btn-primary mt-6 w-full'}
        disabled={!live}
        onClick={() => onOpen(event.key)}
      >
        {completed ? (
          <>
            <CheckCircle2 size={16} /> Completed
          </>
        ) : inProgress ? (
          <>
            <RotateCcw size={16} /> Resume Assessment
          </>
        ) : (
          <>
            <PlayCircle size={16} /> Start {event.name}
          </>
        )}
      </button>
      {!live && !completed && <p className="mt-2 text-center text-xs text-slate-500">Available when the admin starts this event.</p>}
      {completed && <p className="mt-2 text-center text-xs text-slate-500">Your submission is locked. Check the success page for your score.</p>}
    </div>
  );
}

export default function Dashboard() {
  const [events, setEvents] = useState([]);
  const [resume, setResume] = useState({ OUTPUT: false, QUIZ: false });
  const [completed, setCompleted] = useState({ OUTPUT: false, QUIZ: false });
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const [{ data: ev }, outS, quizS] = await Promise.all([
          api.get('/events'),
          api.get('/attempts/status', { params: { eventKey: 'OUTPUT' } }),
          api.get('/attempts/status', { params: { eventKey: 'QUIZ' } }),
        ]);
        if (!alive) return;
        setEvents(ev.events);
        setResume({
          OUTPUT: !!(outS.data && outS.data.attemptId),
          QUIZ: !!(quizS.data && quizS.data.attemptId),
        });
        setCompleted({
          OUTPUT: !!(outS.data && outS.data.completed),
          QUIZ: !!(quizS.data && quizS.data.completed),
        });
      } catch {
        /* handled by interceptor */
      }
    }
    load();
    const t = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  async function openEvent(key) {
    setError('');
    if (key === 'OUTPUT') {
      navigate('/event/output');
      return;
    }
    try {
      const { data } = await api.post('/attempts/start', { eventKey: 'QUIZ' });
      navigate(`/assessment/${data.attempt.id}`);
    } catch (err) {
      // attempt may already be completed (409) or the event may not be active;
      // fall back to resuming an in-progress attempt when one exists
      try {
        const cur = await api.get('/attempts/status', { params: { eventKey: 'QUIZ' } });
        if (cur.data.attemptId) {
          navigate(`/assessment/${cur.data.attemptId}`);
          return;
        }
      } catch {
        /* fall through */
      }
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <div className="cc-card mb-8 overflow-hidden">
        <div className="bg-gradient-to-r from-violet-600/25 via-blue-600/20 to-transparent p-8">
          <h1 className="text-3xl font-extrabold tracking-tight">
            Welcome back, <span className="bg-gradient-to-r from-violet-300 to-blue-300 bg-clip-text text-transparent">{user?.name}</span>!
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Code Clash is a competitive programming battleground with two events: a fast-paced quiz and a
            precision-driven "Guess the Output" challenge. Pick an event below once it goes live. Good luck!
          </p>
          {user?.participantId && (
            <p className="mt-3 text-xs uppercase tracking-widest text-violet-300">Participant ID: {user.participantId}</p>
          )}
        </div>
      </div>

      <div className="cc-fade-in grid gap-6 md:grid-cols-2">
        {events.map((e) => (
          <EventCard key={e.key} event={e} resume={resume} completed={completed[e.key]} onOpen={openEvent} />
        ))}
        {events.length === 0 && (
          <>
            <CardSkeleton />
            <CardSkeleton />
          </>
        )}
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">{error}</div>
      )}
    </div>
  );
}
