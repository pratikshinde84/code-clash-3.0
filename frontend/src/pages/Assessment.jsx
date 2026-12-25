import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, SendHorizonal, Timer, ShieldAlert } from 'lucide-react';
import api, { assetUrl, errorMessage } from '../api/client';

function formatClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function Assessment() {
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const [payload, setPayload] = useState(null);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const [warn, setWarn] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submittedRef = useRef(false);
  const startedAtRef = useRef(Date.now());
  const baseRemainingRef = useRef(0);
  const answersRef = useRef({});
  const savedRef = useRef({});
  const saveTimersRef = useRef({});
  const savingRef = useRef(Promise.resolve());

  const questions = useMemo(() => (payload ? payload.questions : []), [payload]);
  const current = questions[index];

  // Keep refs in sync so debounced saves and the final flush always see the
  // latest typed values, even if a save request from an earlier keystroke is
  // still in flight (that race is what truncated answers to a prefix).
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const persistAnswer = useCallback(
    (questionId, answer) => {
      const token = (savingRef.current = savingRef.current.then(async () => {
        try {
          await api.put(`/attempts/${attemptId}/answers`, { questionId, answer });
          savedRef.current[questionId] = answer;
        } catch {
          /* retried by the next flush or the final submit */
        }
      }));
      return token;
    },
    [attemptId]
  );

  const scheduleSave = useCallback(
    (questionId, answer) => {
      clearTimeout(saveTimersRef.current[questionId]);
      saveTimersRef.current[questionId] = setTimeout(() => persistAnswer(questionId, answer), 500);
    },
    [persistAnswer]
  );

  const flushSaves = useCallback(async () => {
    Object.values(saveTimersRef.current).forEach(clearTimeout);
    saveTimersRef.current = {};
    const pending = Object.entries(answersRef.current).filter(
      ([qid, val]) => savedRef.current[qid] !== val
    );
    await Promise.all(pending.map(([qid, val]) => persistAnswer(Number(qid), val)));
    await savingRef.current;
  }, [persistAnswer]);

  const finish = useCallback(
    async (auto) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      try {
        await flushSaves(); // grade exactly what the participant typed
        const { data } = await api.post(`/attempts/${attemptId}/submit`, { auto });
        navigate('/submitted', { state: { result: data, eventName: payload?.attempt.eventName } });
      } catch (err) {
        submittedRef.current = false;
        setError(errorMessage(err));
      }
    },
    [attemptId, navigate, payload, flushSaves]
  );

  // Load / restore attempt state (survives refresh: timer comes from server).
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const { data } = await api.get(`/attempts/${attemptId}`);
        if (!alive || submittedRef.current) return;
        if (['SUBMITTED', 'AUTO_SUBMITTED', 'ADMIN_ENDED'].includes(data.attempt.status)) {
          submittedRef.current = true;
          navigate('/submitted', { state: { result: { attemptId: Number(attemptId), status: data.attempt.status }, restored: true } });
          return;
        }
        setPayload(data);
        setAnswers((prev) => {
          const merged = { ...data.answers, ...prev };
          answersRef.current = merged;
          for (const [qid, val] of Object.entries(data.answers)) {
            if (!(qid in prev)) savedRef.current[qid] = val;
          }
          return merged;
        });
        setPaused(data.attempt.status === 'PAUSED');
        baseRemainingRef.current = data.attempt.remainingMs;
        startedAtRef.current = Date.now();
        setRemainingMs(data.attempt.remainingMs);
        // detect a page refresh for this attempt (anti-cheat signal)
        const key = `cc_seen_${attemptId}`;
        if (sessionStorage.getItem(key)) {
          api.post(`/attempts/${attemptId}/violation`, { type: 'PAGE_REFRESH', details: 'Assessment page reloaded' }).catch(() => {});
        } else {
          sessionStorage.setItem(key, '1');
        }
      } catch (err) {
        setError(errorMessage(err, 'Could not load the assessment.'));
      }
    }
    load();
    const poll = setInterval(load, 12000);
    return () => {
      alive = false;
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  // Countdown driven by the server-provided remaining time.
  useEffect(() => {
    const t = setInterval(() => {
      if (!paused) {
        setRemainingMs(Math.max(0, baseRemainingRef.current - (Date.now() - startedAtRef.current)));
      }
    }, 250);
    return () => clearInterval(t);
  }, [paused]);

  useEffect(() => {
    if (payload && !paused && remainingMs <= 0 && !submittedRef.current) {
      finish(true);
    }
  }, [remainingMs, paused, payload, finish]);

  // Anti-cheat: copy/paste blocking + tab switching / focus loss / right-click logging.
  useEffect(() => {
    const violation = (type, details) => {
      api.post(`/attempts/${attemptId}/violation`, { type, details }).catch(() => {});
      setWarn(type.replace(/_/g, ' '));
      setTimeout(() => setWarn(''), 4000);
    };
    const onVisibility = () => {
      if (document.hidden) violation('TAB_SWITCH', 'Participant switched away from the assessment tab');
    };
    const onBlur = () => violation('WINDOW_BLUR', 'Assessment window lost focus');
    const onContextMenu = (e) => {
      e.preventDefault();
      violation('RIGHT_CLICK', 'Context menu blocked inside assessment');
    };
    const blockCopyPaste = (e) => {
      e.preventDefault();
      violation('COPY_PASTE_ATTEMPT', 'Copy/paste shortcut blocked inside assessment');
    };
    const onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'a', 's'].includes(k)) {
        e.preventDefault();
        violation('COPY_PASTE_ATTEMPT', `Blocked shortcut Ctrl+${k.toUpperCase()}`);
      }
    };
    const onSelectStart = (e) => {
      if (e.target.closest('[data-selectable="true"]')) return;
      e.preventDefault();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('copy', blockCopyPaste);
    document.addEventListener('paste', blockCopyPaste);
    document.addEventListener('cut', blockCopyPaste);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('selectstart', onSelectStart);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('copy', blockCopyPaste);
      document.removeEventListener('paste', blockCopyPaste);
      document.removeEventListener('cut', blockCopyPaste);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('selectstart', onSelectStart);
    };
  }, [attemptId]);

  function setAnswer(questionId, value) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    scheduleSave(questionId, value);
  }

  function goTo(nextIndex) {
    flushSaves(); // persist the current answer before leaving the question
    setIndex(nextIndex);
  }

  if (!payload) {
    return (
      <div className="min-h-screen px-4 py-8">
        <div className="cc-fade-in mx-auto max-w-5xl space-y-5">
          <div className="cc-skeleton h-14 w-64" />
          <div className="cc-skeleton h-3 w-full max-w-2xl" />
          <div className="cc-card p-8">
            <div className="cc-skeleton h-[46vh] w-full" />
            <div className="cc-skeleton mt-5 h-11 w-full" />
          </div>
        </div>
      </div>
    );
  }

  const answeredCount = questions.filter((q) => (answers[q.id] || '').trim() !== '').length;
  const isLast = index === questions.length - 1;
  const danger = remainingMs < 60000;

  return (
    <div className="min-h-screen select-none" onContextMenu={(e) => e.preventDefault()}>
      <div className="sticky top-0 z-40 border-b border-white/10 bg-night/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <div className="text-sm font-bold">{payload.attempt.eventName}</div>
            <div className="text-xs text-slate-400">{payload.attempt.totalQuestions} questions • {payload.attempt.durationMinutes} minutes</div>
          </div>
          <div className={`flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-2xl font-bold tabular-nums ${danger ? 'bg-rose-500/15 text-rose-300 border border-rose-500/40 animate-pulse' : 'bg-violet-600/15 text-violet-200 border border-violet-500/30'}`}>
            <Timer size={22} /> {formatClock(remainingMs)}
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-4 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {questions.map((q, i) => {
              const done = (answers[q.id] || '').trim() !== '';
              return (
                <span
                  key={q.id}
                  className={`h-1.5 flex-1 min-w-[24px] rounded-full transition-all ${i === index ? 'bg-gradient-to-r from-violet-500 to-blue-500' : done ? 'bg-emerald-500/70' : 'bg-white/15'}`}
                  title={`Question ${i + 1}${done ? ' (answered)' : ' (unanswered)'}`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {paused && (
        <div className="mx-auto mt-6 max-w-5xl rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-center text-amber-200">
          The assessment has been paused by the admin. Your timer is frozen — wait here for it to resume.
        </div>
      )}
      {warn && (
        <div className="mx-auto mt-4 flex max-w-5xl items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <ShieldAlert size={16} /> Warning: {warn} — this activity has been recorded as suspicious.
        </div>
      )}
      {error && (
        <div className="mx-auto mt-4 max-w-5xl rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</div>
      )}

      <div className="mx-auto max-w-5xl px-4 py-8">
        {current && (
          <div className="cc-card p-6 md:p-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Question {index + 1} of {questions.length}</h2>
              <span className="cc-badge bg-blue-500/15 text-blue-300">
                {answeredCount}/{questions.length} answered
              </span>
            </div>

            {current.type === 'MCQ' ? (
              <div>
                <p className="mb-5 whitespace-pre-wrap text-base leading-relaxed text-slate-100">{current.text}</p>
                <div className="grid gap-3">
                  {current.options.map((o) => {
                    const selected = answers[current.id] === o.id;
                    return (
                      <button
                        key={o.id}
                        onClick={() => setAnswer(current.id, o.id)}
                        disabled={paused}
                        className={`w-full rounded-xl border p-4 text-left text-sm transition-all ${selected ? 'border-violet-500 bg-violet-600/20 text-white shadow-lg shadow-violet-900/30' : 'border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10'}`}
                      >
                        <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/10 text-xs font-bold">{String.fromCharCode(65 + o.order - 1)}</span>
                        {o.text}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex justify-center rounded-2xl border border-white/10 bg-black/40 p-4">
                  <img src={assetUrl(current.imageUrl)} alt={`Question ${current.order}`} className="max-h-[55vh] w-auto max-w-full rounded-lg" />
                </div>
                {current.note && (
                  <p className="mt-3 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200">
                    Note: {current.note}
                  </p>
                )}
                <div className="mt-5">
                  <label className="cc-label">Your answer — write the exact output (or “error”):</label>
                  <textarea
                    data-selectable="true"
                    className="cc-input min-h-[96px] font-mono"
                    placeholder="Type the exact output here..."
                    value={answers[current.id] || ''}
                    onChange={(e) => setAnswer(current.id, e.target.value)}
                    disabled={paused}
                    onPaste={(e) => e.preventDefault()}
                    onCopy={(e) => e.preventDefault()}
                  />
                  <p className="mt-1.5 text-xs text-slate-500">Answers are saved automatically as you type.</p>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <button className="cc-btn-ghost" onClick={() => goTo(Math.max(0, index - 1))} disabled={index === 0}>
            <ChevronLeft size={16} /> Previous
          </button>
          {isLast ? (
            <button className="cc-btn-primary" onClick={() => setShowConfirm(true)} disabled={busy}>
              <SendHorizonal size={16} /> Submit Assessment
            </button>
          ) : (
            <button className="cc-btn-primary" onClick={() => goTo(Math.min(questions.length - 1, index + 1))}>
              Next <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="cc-card w-full max-w-md p-6 animate-[fadeIn_.25s_ease]">
            <h3 className="text-lg font-bold">Submit Assessment?</h3>
            <p className="mt-2 text-sm text-slate-300">
              You have answered <span className="font-semibold text-emerald-300">{answeredCount}</span> of{' '}
              <span className="font-semibold">{questions.length}</span> questions.
              {questions.length - answeredCount > 0 && (
                <>
                  {' '}
                  <span className="text-amber-300">{questions.length - answeredCount} question(s) are still unanswered.</span>
                </>
              )}
            </p>
            <p className="mt-2 text-xs text-slate-500">Once submitted you cannot modify your answers.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button className="cc-btn-ghost" onClick={() => setShowConfirm(false)}>Cancel</button>
              <button
                className="cc-btn-primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await finish(false);
                  setBusy(false);
                }}
              >
                {busy ? 'Submitting...' : 'Confirm Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
