import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Save, X } from 'lucide-react';
import api, { errorMessage } from '../../api/client';
import { CardSkeleton } from '../../components/Skeleton.jsx';

const EMPTY = { text: '', options: ['', '', '', ''], correctIndex: 0 };

export default function QuizQuestions() {
  const [questions, setQuestions] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await api.get('/admin/events/QUIZ/questions');
    setQuestions(data.questions);
  }
  useEffect(() => {
    load().catch(() => {});
  }, []);

  function reset() {
    setForm(EMPTY);
    setEditingId(null);
  }

  async function save() {
    setMsg('');
    setBusy(true);
    try {
      if (editingId) {
        await api.put(`/admin/events/QUIZ/questions/${editingId}`, form);
      } else {
        await api.post('/admin/events/QUIZ/questions', form);
      }
      reset();
      await load();
      setMsg(editingId ? 'Question updated.' : 'Question added.');
    } catch (err) {
      setMsg(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id) {
    try {
      await api.delete(`/admin/questions/${id}`);
      await load();
    } catch (err) {
      setMsg(errorMessage(err));
    }
  }

  function edit(q) {
    setEditingId(q.id);
    setForm({
      text: q.text,
      options: [...q.options.map((o) => o.text), '', '', '', ''].slice(0, Math.max(4, q.options.length)),
      correctIndex: Math.max(0, q.options.findIndex((o) => o.id === q.correctOptionId)),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const setOption = (i, v) =>
    setForm((f) => ({ ...f, options: f.options.map((o, idx) => (idx === i ? v : o)) }));

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Quiz Competition — Questions</h1>
      <p className="mb-6 mt-1 text-sm text-slate-400">Create multiple-choice questions, mark the correct option, and manage them here. Correct answers are graded server-side and never sent to participants.</p>

      {msg && <div className="mb-4 rounded-xl border border-violet-500/30 bg-violet-600/10 px-4 py-2.5 text-sm text-violet-200">{msg}</div>}

      <div className="cc-card mb-6 p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">{editingId ? 'Edit question' : 'Add a new question'}</h3>
          {editingId && (
            <button className="cc-btn-ghost !py-1.5 !px-3 text-xs" onClick={reset}>
              <X size={13} /> Cancel edit
            </button>
          )}
        </div>
        <div className="space-y-4">
          <div>
            <label className="cc-label">Question text</label>
            <textarea className="cc-input min-h-[70px]" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="What is the output of print(2 ** 3 ** 2)?" />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {form.options.map((opt, i) => (
              <div key={i}>
                <label className={`cc-label flex items-center gap-2 ${form.correctIndex === i ? 'text-emerald-300' : ''}`}>
                  <input type="radio" checked={form.correctIndex === i} onChange={() => setForm({ ...form, correctIndex: i })} />
                  Option {String.fromCharCode(65 + i)} {form.correctIndex === i && '(correct)'}
                </label>
                <input className="cc-input" value={opt} onChange={(e) => setOption(i, e.target.value)} placeholder={`Option ${String.fromCharCode(65 + i)}`} />
              </div>
            ))}
          </div>
          <button className="cc-btn-primary" onClick={save} disabled={busy}>
            {editingId ? <><Save size={15} /> Update Question</> : <><Plus size={15} /> Add Question</>}
          </button>
        </div>
      </div>

      <div className="cc-fade-in space-y-3">
        {questions === null &&
          [0, 1, 2].map((i) => (
            <div key={i} className="cc-card p-5 space-y-3">
              <div className="cc-skeleton h-3 w-24" />
              <div className="cc-skeleton h-4 w-2/3" />
              <div className="cc-skeleton h-8 w-full" />
            </div>
          ))}
        {(questions || []).map((q) => (
          <div key={q.id} className="cc-card p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-500">Question {q.order}</div>
                <div className="mt-1 font-medium">{q.text}</div>
                <ul className="mt-2 grid gap-1.5 md:grid-cols-2">
                  {q.options.map((o) => {
                    const correct = o.id === q.correctOptionId;
                    return (
                      <li key={o.id} className={`rounded-lg border px-3 py-1.5 text-sm ${correct ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'border-white/10 bg-white/5'}`}>
                        {o.text} {correct && '✓'}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="flex shrink-0 gap-2">
                <button className="cc-btn-ghost !p-2" title="Edit" onClick={() => edit(q)}>
                  <Pencil size={14} />
                </button>
                <button className="cc-btn-danger !p-2" title="Delete" onClick={() => remove(q.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}
        {questions !== null && questions.length === 0 && <div className="cc-card p-10 text-center text-sm text-slate-500">No quiz questions yet.</div>}
      </div>
    </div>
  );
}
