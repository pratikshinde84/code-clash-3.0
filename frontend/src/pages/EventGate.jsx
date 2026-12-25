import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, ShieldAlert, CheckCircle2, PlayCircle, AlertTriangle } from 'lucide-react';
import api, { errorMessage } from '../api/client';

const INSTRUCTIONS = [
  'You are only supposed to write the output of the program. If you think it will produce an error, simply write “error”.',
  'You are given 20 minutes to solve these questions.',
  'Each question carries 10 marks. A correct answer earns 10 marks; any mistake or unanswered question earns 0 marks. Total: 10 × 5 = 50 marks.',
  'Participants must write the exact output of the program. Any grammatical or formatting mistake results in 0 marks for that question.',
  'No extra explanation required. Exact formatting is compulsory.',
  'There are no typing mistakes in the following codes.',
];

export default function EventGate() {
  const [step, setStep] = useState('password'); // password | instructions
  const [password, setPassword] = useState('');
  const [read, setRead] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  useEffect(() => {
    api
      .get('/events')
      .then(({ data }) => setEvent(data.events.find((e) => e.key === 'OUTPUT')))
      .catch(() => {});
  }, []);

  async function verifyPassword(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/events/output/verify', { password });
      setStep('instructions');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function startAssessment() {
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post('/attempts/start', { eventKey: 'OUTPUT', password });
      navigate(`/assessment/${data.attempt.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight">Guess the Output</h1>
        <p className="mt-2 text-sm text-slate-400">
          5 questions • 20 minutes • 10 marks each (total 50). Identify the exact output of the given programming code.
        </p>
      </div>

      {step === 'password' && (
        <div className="cc-card mx-auto max-w-md p-8 animate-[fadeIn_.3s_ease]">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-600/20">
            <KeyRound className="text-violet-300" />
          </div>
          <h2 className="text-center text-lg font-bold">Event Password Required</h2>
          <p className="mb-5 mt-1 text-center text-sm text-slate-400">
            Enter the event password shared by the organisers to unlock this assessment.
          </p>
          <form onSubmit={verifyPassword} className="space-y-4">
            <input
              type="password"
              className="cc-input text-center tracking-[0.3em]"
              placeholder="EVENT PASSWORD"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              required
            />
            {error && (
              <p className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
                <AlertTriangle size={15} /> {error}
              </p>
            )}
            <button className="cc-btn-primary w-full" disabled={busy || !password}>
              {busy ? 'Verifying...' : 'Unlock Instructions'}
            </button>
          </form>
          {event && (
            <p className="mt-4 text-center text-xs text-slate-500">
              Event status: <span className="text-slate-300">{event.status}</span>
            </p>
          )}
        </div>
      )}

      {step === 'instructions' && (
        <div className="cc-card p-8 animate-[fadeIn_.3s_ease]">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10">
              <ShieldAlert className="text-amber-300" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Instructions — read carefully before starting</h2>
              <p className="text-xs text-slate-400">The assessment timer starts the moment you press Start.</p>
            </div>
          </div>

          <ol className="space-y-3">
            {INSTRUCTIONS.map((text, i) => (
              <li key={i} className="flex gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5 text-sm leading-relaxed text-slate-200">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-blue-600 text-xs font-bold text-white">
                  {i + 1}
                </span>
                {text}
              </li>
            ))}
          </ol>

          <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-violet-500/30 bg-violet-600/10 p-4 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-violet-500"
              checked={read}
              onChange={(e) => setRead(e.target.checked)}
            />
            <span className="text-slate-200">I have read and understood all the instructions above. My timer of 20 minutes will begin when I start.</span>
          </label>

          {error && (
            <p className="mt-4 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              <AlertTriangle size={15} /> {error}
            </p>
          )}

          <div className="mt-6 flex justify-end">
            {read && (
              <button className="cc-btn-primary animate-[fadeIn_.3s_ease]" onClick={startAssessment} disabled={busy}>
                <PlayCircle size={17} /> {busy ? 'Starting...' : 'Start Assessment'}
              </button>
            )}
            {!read && (
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <CheckCircle2 size={14} /> Tick the confirmation box above to reveal the Start button.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
