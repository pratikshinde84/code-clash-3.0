import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Trophy, Home, Clock } from 'lucide-react';

export default function Submitted() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const result = state?.result || {};

  useEffect(() => {
    if (!state?.result) navigate('/dashboard', { replace: true });
  }, [state, navigate]);

  const total = result.total ?? 5;

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="cc-card max-w-md p-10 text-center animate-[fadeIn_.4s_ease]">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/40">
          <CheckCircle2 size={34} className="text-emerald-400" />
        </div>
        <h1 className="text-2xl font-extrabold">Assessment Submitted</h1>
        <p className="mt-2 text-sm text-slate-400">
          {result.status === 'AUTO_SUBMITTED'
            ? 'Your time expired and your saved answers were submitted automatically.'
            : result.status === 'ADMIN_ENDED'
            ? 'The assessment was ended by the admin and your saved answers were submitted.'
            : 'Your responses have been recorded successfully. Further modifications are locked.'}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
              <Trophy size={13} className="text-amber-300" /> Score
            </div>
            <div className="mt-1 text-2xl font-extrabold text-amber-300">{result.score ?? '—'}</div>
            <div className="text-[11px] text-slate-500">out of {total * 10}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
              <Clock size={13} className="text-violet-300" /> Correct
            </div>
            <div className="mt-1 text-2xl font-extrabold text-violet-300">{result.correctCount ?? '—'}</div>
            <div className="text-[11px] text-slate-500">of {total} questions</div>
          </div>
        </div>

        <button className="cc-btn-primary mt-8 w-full" onClick={() => navigate('/dashboard')}>
          <Home size={16} /> Back to Dashboard
        </button>
      </div>
    </div>
  );
}
