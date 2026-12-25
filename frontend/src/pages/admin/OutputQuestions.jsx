import React, { useEffect, useRef, useState } from 'react';
import { Upload, Trash2, ArrowUp, ArrowDown, Replace } from 'lucide-react';
import api, { assetUrl, errorMessage } from '../../api/client';
import { CardSkeleton } from '../../components/Skeleton.jsx';

export default function OutputQuestions() {
  const [questions, setQuestions] = useState(null);
  const [msg, setMsg] = useState('');
  const [file, setFile] = useState(null);
  const [correctAnswer, setCorrectAnswer] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const replaceRefs = useRef({});

  async function load() {
    const { data } = await api.get('/admin/events/OUTPUT/questions');
    setQuestions(data.questions);
  }
  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function upload() {
    if (!file || !correctAnswer.trim()) {
      setMsg('Choose an image and enter the expected output before uploading.');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('correctAnswer', correctAnswer);
      fd.append('note', note);
      await api.post('/admin/events/OUTPUT/questions', fd);
      setFile(null);
      setCorrectAnswer('');
      setNote('');
      await load();
      setMsg('Question uploaded.');
    } catch (err) {
      setMsg(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function replaceImage(id) {
    const input = replaceRefs.current[id];
    if (!input || !input.files || !input.files[0]) return;
    const fd = new FormData();
    fd.append('image', input.files[0]);
    try {
      await api.put(`/admin/events/OUTPUT/questions/${id}`, fd);
      await load();
      setMsg('Image replaced.');
    } catch (err) {
      setMsg(errorMessage(err));
    }
  }

  async function setAnswer(id, value) {
    try {
      await api.put(`/admin/events/OUTPUT/questions/${id}`, { correctAnswer: value });
      await load();
    } catch (err) {
      setMsg(errorMessage(err));
    }
  }

  async function saveNote(id, value) {
    try {
      await api.put(`/admin/events/OUTPUT/questions/${id}`, { note: value });
      await load();
    } catch (err) {
      setMsg(errorMessage(err));
    }
  }

  async function remove(id) {
    try {
      await api.delete(`/admin/questions/${id}`);
      await load();
      setMsg('Question deleted.');
    } catch (err) {
      setMsg(errorMessage(err));
    }
  }

  async function move(index, dir) {
    const next = [...questions];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    try {
      await api.post('/admin/events/OUTPUT/questions/reorder', { order: next.map((q) => q.id) });
      await load();
    } catch (err) {
      setMsg(errorMessage(err));
    }
  }

  const full = (questions?.length ?? 0) >= 5;

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Guess the Output — Questions</h1>
      <p className="mb-6 mt-1 text-sm text-slate-400">Upload exactly 5 question images with their expected outputs. Images are stored on the server and served via stored URLs.</p>

      {msg && <div className="mb-4 rounded-xl border border-violet-500/30 bg-violet-600/10 px-4 py-2.5 text-sm text-violet-200">{msg}</div>}

      <div className="cc-card mb-6 p-6">
        <h3 className="mb-4 font-semibold">Upload question {(questions?.length ?? 0) + 1} {full && <span className="text-xs text-amber-300">(limit of 5 reached — delete one to add another)</span>}</h3>
        <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
          <div>
            <label className="cc-label">Question image (PNG / JPG / WEBP, max 5 MB)</label>
            <input
              type="file"
              accept="image/*"
              className="cc-input file:mr-3 file:rounded-lg file:border-0 file:bg-violet-600 file:px-3 file:py-1.5 file:text-white"
              onChange={(e) => setFile(e.target.files ? e.target.files[0] : null)}
              disabled={full}
            />
            {file && (
              <div className="mt-3 rounded-xl border border-white/10 bg-black/40 p-3">
                <img src={URL.createObjectURL(file)} alt="preview" className="max-h-40 rounded-lg" />
              </div>
            )}
          </div>
          <div>
            <label className="cc-label">Expected output (grading key — never shown to participants)</label>
            <input
              className="cc-input font-mono"
              placeholder="exact expected output"
              value={correctAnswer}
              onChange={(e) => setCorrectAnswer(e.target.value)}
              disabled={full}
            />
            <label className="cc-label mt-3">Note shown to participants (optional)</label>
            <input
              className="cc-input"
              placeholder="e.g. Enter inputs separated by spaces."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={full}
            />
            <button className="cc-btn-primary mt-4" onClick={upload} disabled={busy || full}>
              <Upload size={15} /> {busy ? 'Uploading…' : 'Upload Question'}
            </button>
          </div>
        </div>
      </div>

      <div className="cc-fade-in grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {(questions || []).map((q, i) => (
          <div key={q.id} className="cc-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="cc-badge bg-violet-600/20 text-violet-200">Question {q.order}</span>
              <div className="flex gap-1">
                <button className="cc-btn-ghost !p-2" title="Move up" onClick={() => move(i, -1)} disabled={i === 0}>
                  <ArrowUp size={14} />
                </button>
                <button className="cc-btn-ghost !p-2" title="Move down" onClick={() => move(i, 1)} disabled={i === questions.length - 1}>
                  <ArrowDown size={14} />
                </button>
                <button className="cc-btn-danger !p-2" title="Delete" onClick={() => remove(q.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/40 p-3">
              <img src={assetUrl(q.imageUrl)} alt={`Question ${q.order}`} className="max-h-56 w-full rounded-lg object-contain" />
            </div>
            <div className="mt-3">
              <label className="cc-label">Expected output</label>
              <input
                className="cc-input font-mono text-sm"
                defaultValue={q.correctAnswer || ''}
                onBlur={(e) => e.target.value !== (q.correctAnswer || '') && setAnswer(q.id, e.target.value)}
              />
            </div>
            <div className="mt-3">
              <label className="cc-label">Participant note</label>
              <input
                className="cc-input text-sm"
                defaultValue={q.note || ''}
                placeholder="e.g. Enter inputs separated by spaces."
                onBlur={(e) => e.target.value !== (q.note || '') && saveNote(q.id, e.target.value)}
              />
            </div>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-blue-300 hover:text-blue-200">
              <Replace size={13} /> Replace image
              <input
                ref={(el) => (replaceRefs.current[q.id] = el)}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={() => replaceImage(q.id)}
              />
            </label>
          </div>
        ))}
        {questions === null && (
          <>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </>
        )}
        {questions !== null && questions.length === 0 && (
          <div className="cc-card col-span-full p-10 text-center text-sm text-slate-500">No question images uploaded yet.</div>
        )}
      </div>
    </div>
  );
}
