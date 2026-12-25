const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const prisma = require('../lib/prisma');
const { authMiddleware, requireAdmin } = require('../lib/auth');
const { emitAdmin } = require('../lib/emit');
const { gradeAttempt } = require('../lib/scoring');

const router = express.Router();
router.use(authMiddleware, requireAdmin);

// ---------- image upload (Guess the Output question images) ----------
const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', '..', 'uploads'),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(png|jpe?g|gif|webp)$/.test(file.mimetype)) return cb(null, true);
    return cb(new Error('Only image files are allowed.'));
  },
});

const MAX_OUTPUT_QUESTIONS = 5;

async function getEvent(key) {
  const eventKey = key === 'QUIZ' ? 'QUIZ' : 'OUTPUT';
  return prisma.event.findUnique({ where: { key: eventKey } });
}

async function gradeAndEnd(attemptId) {
  return gradeAttempt(attemptId, 'ADMIN_ENDED');
}

// ---------- Overview statistics ----------
router.get('/overview', async (_req, res) => {
  const [participants, attempts, active, completed, outputEvent, quizEvent] = await Promise.all([
    prisma.user.count({ where: { role: 'PARTICIPANT' } }),
    prisma.attempt.count(),
    prisma.attempt.count({ where: { status: { in: ['IN_PROGRESS', 'PAUSED'] } } }),
    prisma.attempt.count({ where: { status: { in: ['SUBMITTED', 'AUTO_SUBMITTED', 'ADMIN_ENDED'] } } }),
    getEvent('OUTPUT'),
    getEvent('QUIZ'),
  ]);
  const agg = await prisma.attempt.aggregate({
    where: { score: { not: null } },
    _avg: { score: true },
    _max: { score: true },
  });
  return res.json({
    totalParticipants: participants,
    totalAttempts: attempts,
    activeParticipants: active,
    completedAssessments: completed,
    averageScore: agg._avg.score ? Math.round(agg._avg.score * 100) / 100 : 0,
    highestScore: agg._max.score ?? 0,
    events: [
      { key: 'OUTPUT', name: outputEvent.name, status: outputEvent.status, durationMinutes: outputEvent.durationMinutes },
      { key: 'QUIZ', name: quizEvent.name, status: quizEvent.status, durationMinutes: quizEvent.durationMinutes },
    ],
  });
});

// ---------- Event management ----------
router.get('/events', async (_req, res) => {
  const events = await prisma.event.findMany({ include: { _count: { select: { questions: true } } } });
  const access = await prisma.adminSetting.findUnique({ where: { key: 'participant_access_enabled' } });
  return res.json({
    events: events.map((e) => ({
      key: e.key,
      name: e.name,
      description: e.description,
      durationMinutes: e.durationMinutes,
      status: e.status,
      questionCount: e._count.questions,
      hasPassword: !!e.passwordHash,
    })),
    participantAccessEnabled: !access || access.value !== 'false',
  });
});

router.patch('/events/:key', async (req, res) => {
  const event = await getEvent(req.params.key);
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  const data = {};
  if (typeof req.body.enabled === 'boolean') data.status = req.body.enabled ? 'READY' : 'DISABLED';
  if (req.body.durationMinutes) data.durationMinutes = Math.max(1, Math.min(180, Number(req.body.durationMinutes)));
  if (typeof req.body.description === 'string') data.description = req.body.description.slice(0, 600);
  const updated = await prisma.event.update({ where: { id: event.id }, data });
  return res.json({ key: updated.key, status: updated.status, durationMinutes: updated.durationMinutes });
});

router.post('/events/:key/password', async (req, res) => {
  const event = await getEvent(req.params.key);
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  const password = String(req.body.password || '');
  if (password.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  await prisma.event.update({
    where: { id: event.id },
    data: { passwordHash: await bcrypt.hash(password, 10) },
  });
  return res.json({ updated: true });
});

router.post('/events/:key/start', async (req, res) => {
  const event = await getEvent(req.params.key);
  const questionCount = await prisma.question.count({ where: { eventId: event.id } });
  if (questionCount === 0) return res.status(400).json({ error: 'Add questions before starting this event.' });
  await prisma.event.update({ where: { id: event.id }, data: { status: 'ACTIVE' } });
  emitAdmin('event:started', { event: event.key });
  return res.json({ status: 'ACTIVE' });
});

router.post('/events/:key/pause', async (req, res) => {
  const event = await getEvent(req.params.key);
  const attempts = await prisma.attempt.findMany({
    where: { eventId: event.id, status: 'IN_PROGRESS' },
  });
  await prisma.$transaction([
    ...attempts.map((a) =>
      prisma.attempt.update({
        where: { id: a.id },
        data: {
          pausedRemainingMs: Math.max(0, new Date(a.endTime).getTime() - Date.now()),
          status: 'PAUSED',
        },
      })
    ),
    prisma.event.update({ where: { id: event.id }, data: { status: 'PAUSED' } }),
  ]);
  emitAdmin('attempt:paused', { event: event.key });
  return res.json({ status: 'PAUSED' });
});

router.post('/events/:key/resume', async (req, res) => {
  const event = await getEvent(req.params.key);
  const attempts = await prisma.attempt.findMany({ where: { eventId: event.id, status: 'PAUSED' } });
  await prisma.$transaction([
    ...attempts.map((a) =>
      prisma.attempt.update({
        where: { id: a.id },
        data: {
          endTime: new Date(Date.now() + (a.pausedRemainingMs ?? 0)),
          status: 'IN_PROGRESS',
        },
      })
    ),
    prisma.event.update({ where: { id: event.id }, data: { status: 'ACTIVE' } }),
  ]);
  emitAdmin('attempt:resumed', { event: event.key });
  return res.json({ status: 'ACTIVE' });
});

router.post('/events/:key/end', async (req, res) => {
  const event = await getEvent(req.params.key);
  const openAttempts = await prisma.attempt.findMany({
    where: { eventId: event.id, status: { in: ['IN_PROGRESS', 'PAUSED'] } },
  });
  for (const attempt of openAttempts) {
    await gradeAndEnd(attempt.id);
  }
  await prisma.event.update({ where: { id: event.id }, data: { status: 'ENDED' } });
  emitAdmin('attempt:ended', { event: event.key, endedAttempts: openAttempts.length });
  return res.json({ status: 'ENDED', endedAttempts: openAttempts.length });
});

// ---------- Question management: Guess the Output ----------
router.get('/events/OUTPUT/questions', async (_req, res) => {
  const questions = await prisma.question.findMany({
    where: { event: { key: 'OUTPUT' }, type: 'OUTPUT' },
    orderBy: { order: 'asc' },
    include: { options: true },
  });
  return res.json({ questions });
});

router.post('/events/OUTPUT/questions', upload.single('image'), async (req, res) => {
  try {
    const event = await getEvent('OUTPUT');
    const count = await prisma.question.count({ where: { eventId: event.id, type: 'OUTPUT' } });
    if (count >= MAX_OUTPUT_QUESTIONS) {
      return res.status(400).json({ error: `Only ${MAX_OUTPUT_QUESTIONS} questions are allowed for this event.` });
    }
    if (!req.file) return res.status(400).json({ error: 'An image file is required.' });
    const correctAnswer = String(req.body.correctAnswer || '').trim();
    if (!correctAnswer) return res.status(400).json({ error: 'The expected output (correct answer) is required.' });

    let order = Number(req.body.order) || count + 1;
    if (order > count + 1) order = count + 1;

    // Make room for the new order slot without violating the unique constraint:
    // first park every existing order at a unique negative value, then shift.
    const existing = await prisma.question.findMany({ where: { eventId: event.id, type: 'OUTPUT' } });
    await prisma.$transaction([
      ...existing.map((q) => prisma.question.update({ where: { id: q.id }, data: { order: -(q.id) } })),
    ]);
    for (const q of existing) {
      if (q.order >= order) {
        await prisma.question.update({ where: { id: q.id }, data: { order: q.order + 1 } });
      }
    }
    const created = await prisma.question.create({
      data: {
        eventId: event.id,
        type: 'OUTPUT',
        imageUrl: `/uploads/${req.file.filename}`,
        correctAnswer,
        note: req.body.note ? String(req.body.note).slice(0, 200) : null,
        order,
      },
    });
    return res.json({ question: created });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Upload failed.' });
  }
});

router.put('/events/OUTPUT/questions/:id', upload.single('image'), async (req, res) => {
  const question = await prisma.question.findUnique({ where: { id: Number(req.params.id) } });
  if (!question || question.type !== 'OUTPUT') return res.status(404).json({ error: 'Question not found.' });
  const data = {};
  if (req.file) data.imageUrl = `/uploads/${req.file.filename}`;
  if (typeof req.body.correctAnswer === 'string') data.correctAnswer = req.body.correctAnswer.trim();
  if (typeof req.body.note === 'string') data.note = req.body.note.slice(0, 200);
  const updated = await prisma.question.update({ where: { id: question.id }, data });
  return res.json({ question: updated });
});

router.post('/events/OUTPUT/questions/reorder', async (req, res) => {
  const ids = Array.isArray(req.body.order) ? req.body.order.map(Number) : [];
  if (!ids.length) return res.status(400).json({ error: 'Order list required.' });
  const event = await getEvent('OUTPUT');
  const questions = await prisma.question.findMany({ where: { eventId: event.id, type: 'OUTPUT' } });
  const valid = ids.filter((id) => questions.some((q) => q.id === id));
  if (valid.length !== questions.length) return res.status(400).json({ error: 'Order list must include every question exactly once.' });
  await prisma.$transaction([
    ...questions.map((q) => prisma.question.update({ where: { id: q.id }, data: { order: -(q.id) } })),
    ...valid.map((id, index) => prisma.question.update({ where: { id }, data: { order: index + 1 } })),
  ]);
  return res.json({ reordered: true });
});

// ---------- Question management: Quiz ----------
router.get('/events/QUIZ/questions', async (_req, res) => {
  const questions = await prisma.question.findMany({
    where: { event: { key: 'QUIZ' }, type: 'MCQ' },
    orderBy: { order: 'asc' },
    include: { options: { orderBy: { order: 'asc' } } },
  });
  return res.json({
    questions: questions.map((q) => ({
      id: q.id,
      order: q.order,
      text: q.text,
      options: q.options.map((o) => ({ id: o.id, text: o.text })),
      correctOptionId: q.correctAnswer,
    })),
  });
});

router.post('/events/QUIZ/questions', async (req, res) => {
  const event = await getEvent('QUIZ');
  const text = String(req.body.text || '').trim();
  const options = Array.isArray(req.body.options) ? req.body.options.map((o) => String(o || '').trim()) : [];
  const correctIndex = Number(req.body.correctIndex);
  if (!text) return res.status(400).json({ error: 'Question text is required.' });
  if (options.length < 2 || options.some((o) => !o)) {
    return res.status(400).json({ error: 'At least two non-empty options are required.' });
  }
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
    return res.status(400).json({ error: 'Select the correct option.' });
  }
  const count = await prisma.question.count({ where: { eventId: event.id, type: 'MCQ' } });
  const created = await prisma.question.create({
    data: { eventId: event.id, type: 'MCQ', text, order: count + 1 },
  });
  const createdOptions = [];
  for (let i = 0; i < options.length; i += 1) {
    createdOptions.push(
      await prisma.questionOption.create({ data: { questionId: created.id, text: options[i], order: i + 1 } })
    );
  }
  await prisma.question.update({
    where: { id: created.id },
    data: { correctAnswer: String(createdOptions[correctIndex].id) },
  });
  return res.json({ question: created });
});

router.put('/events/QUIZ/questions/:id', async (req, res) => {
  const question = await prisma.question.findUnique({ where: { id: Number(req.params.id) } });
  if (!question || question.type !== 'MCQ') return res.status(404).json({ error: 'Question not found.' });
  const text = String(req.body.text || '').trim();
  const options = Array.isArray(req.body.options) ? req.body.options.map((o) => String(o || '').trim()) : [];
  const correctIndex = Number(req.body.correctIndex);
  if (!text || options.length < 2 || options.some((o) => !o) || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
    return res.status(400).json({ error: 'Invalid question payload.' });
  }
  await prisma.questionOption.deleteMany({ where: { questionId: question.id } });
  await prisma.question.update({ where: { id: question.id }, data: { text } });
  const createdOptions = [];
  for (let i = 0; i < options.length; i += 1) {
    createdOptions.push(
      await prisma.questionOption.create({ data: { questionId: question.id, text: options[i], order: i + 1 } })
    );
  }
  await prisma.question.update({
    where: { id: question.id },
    data: { correctAnswer: String(createdOptions[correctIndex].id) },
  });
  return res.json({ updated: true });
});

// ---------- Shared question delete ----------
router.delete('/questions/:id', async (req, res) => {
  const question = await prisma.question.findUnique({ where: { id: Number(req.params.id) } });
  if (!question) return res.status(404).json({ error: 'Question not found.' });
  await prisma.question.delete({ where: { id: question.id } });
  const rest = await prisma.question.findMany({
    where: { eventId: question.eventId },
    orderBy: { order: 'asc' },
  });
  await prisma.$transaction([
    ...rest.map((q) => prisma.question.update({ where: { id: q.id }, data: { order: -(q.id) } })),
    ...rest.map((q, i) => prisma.question.update({ where: { id: q.id }, data: { order: i + 1 } })),
  ]);
  return res.json({ deleted: true });
});

// ---------- Participant management ----------
router.get('/participants', async (req, res) => {
  const search = String(req.query.search || '').trim();
  const eventFilter = req.query.event === 'QUIZ' || req.query.event === 'OUTPUT' ? req.query.event : undefined;
  const statusFilter = req.query.status || undefined;
  const users = await prisma.user.findMany({
    where: {
      role: 'PARTICIPANT',
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    include: {
      attempts: {
        include: { event: true },
        where: eventFilter ? { event: { key: eventFilter } } : undefined,
      },
    },
  });
  const rows = [];
  for (const user of users) {
    if (user.attempts.length === 0) {
      if (statusFilter) continue;
      rows.push({
        participantId: user.participantId,
        name: user.name,
        loginTime: user.createdAt,
        attemptId: null,
        assessmentName: null,
        startTime: null,
        submissionTime: null,
        status: 'REGISTERED',
        score: null,
        violationsCount: 0,
      });
    }
    for (const attempt of user.attempts) {
      if (statusFilter && statusFilter !== attempt.status && statusFilter !== 'IN_PROGRESS_ANY') {
        continue;
      }
      if (statusFilter === 'IN_PROGRESS_ANY' && !['IN_PROGRESS', 'PAUSED'].includes(attempt.status)) continue;
      rows.push({
        participantId: user.participantId,
        name: user.name,
        loginTime: user.createdAt,
        attemptId: attempt.id,
        assessmentName: attempt.event.name,
        startTime: attempt.startTime,
        submissionTime: attempt.submissionTime,
        status: attempt.status,
        score: attempt.score,
        violationsCount: attempt.violationsCount,
      });
    }
  }
  return res.json({ rows });
});

// ---------- Results & leaderboard ----------
async function buildResultRows(eventKey) {
  const event = await getEvent(eventKey);
  const questions = await prisma.question.findMany({
    where: { eventId: event.id },
    orderBy: { order: 'asc' },
  });
  const attempts = await prisma.attempt.findMany({
    where: { eventId: event.id, status: { in: ['SUBMITTED', 'AUTO_SUBMITTED', 'ADMIN_ENDED'] } },
    include: { user: true, answers: true },
  });
  const rows = attempts.map((attempt) => {
    const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
    const correct = attempt.answers.filter((a) => a.isCorrect).length;
    const answered = attempt.answers.filter((a) => a.answer && a.answer.trim() !== '').length;
    const total = questions.length;
    const timeTakenSec = Math.round(
      ((attempt.submissionTime ? new Date(attempt.submissionTime) : new Date()) - new Date(attempt.startTime)) / 1000
    );
    const row = {
      rank: 0,
      attemptId: attempt.id,
      participantId: attempt.user.participantId,
      name: attempt.user.name,
      status: attempt.status,
      score: attempt.score ?? correct * 10,
      correctCount: correct,
      answeredCount: answered,
      unansweredCount: total - answered,
      totalQuestions: total,
      timeTakenSec,
      violationsCount: attempt.violationsCount,
      startTime: attempt.startTime,
      submissionTime: attempt.submissionTime,
    };
    if (eventKey === 'OUTPUT') {
      row.answers = questions.map((q) => {
        const rec = answerMap.get(q.id);
        return rec ? rec.answer : '';
      });
      row.correctFlags = questions.map((q) => {
        const rec = answerMap.get(q.id);
        return !!(rec && rec.isCorrect);
      });
    } else {
      row.wrongCount = answered - correct;
      row.unansweredCount = total - answered;
    }
    return row;
  });
  rows.sort((a, b) => b.score - a.score || a.timeTakenSec - b.timeTakenSec);
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });
  return { event: eventKey, eventName: event.name, questions: questions.map((q) => q.order), rows };
}

router.get('/results', async (req, res) => {
  const eventKey = req.query.event === 'QUIZ' ? 'QUIZ' : 'OUTPUT';
  return res.json(await buildResultRows(eventKey));
});

function csvEscape(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

router.get('/results/export', async (req, res) => {
  const eventKey = req.query.event === 'QUIZ' ? 'QUIZ' : 'OUTPUT';
  const { rows, eventName } = await buildResultRows(eventKey);
  const headers =
    eventKey === 'OUTPUT'
      ? ['Rank', 'Participant ID', 'Participant Name', 'Q1 Answer', 'Q2 Answer', 'Q3 Answer', 'Q4 Answer', 'Q5 Answer', 'Correct Answers', 'Score', 'Time Taken (sec)', 'Submission Status']
      : ['Rank', 'Participant ID', 'Participant Name', 'Total Questions', 'Correct', 'Incorrect', 'Unanswered', 'Final Score', 'Time Taken (sec)', 'Submission Status'];
  const lines = [headers.join(',')];
  for (const r of rows) {
    if (eventKey === 'OUTPUT') {
      const padded = [...r.answers, '', '', '', '', ''].slice(0, 5);
      lines.push(
        [
          r.rank,
          r.participantId,
          r.name,
          ...padded,
          r.correctCount,
          r.score,
          r.timeTakenSec,
          r.status,
        ].map(csvEscape).join(',')
      );
    } else {
      lines.push(
        [
          r.rank,
          r.participantId,
          r.name,
          r.totalQuestions,
          r.correctCount,
          r.wrongCount,
          r.unansweredCount,
          r.score,
          r.timeTakenSec,
          r.status,
        ].map(csvEscape).join(',')
      );
    }
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="code-clash-${eventKey.toLowerCase()}-results.csv"`);
  return res.send(lines.join('\n'));
});

// ---------- Individual attempt detail ----------
router.get('/attempts/:id', async (req, res) => {
  const attempt = await prisma.attempt.findUnique({
    where: { id: Number(req.params.id) },
    include: {
      user: true,
      event: { include: { questions: { orderBy: { order: 'asc' }, include: { options: { orderBy: { order: 'asc' } } } } } },
      answers: true,
      violations: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!attempt) return res.status(404).json({ error: 'Attempt not found.' });
  const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
  return res.json({
    attempt: {
      id: attempt.id,
      participantId: attempt.user.participantId,
      name: attempt.user.name,
      eventName: attempt.event.name,
      status: attempt.status,
      score: attempt.score,
      violationsCount: attempt.violationsCount,
      startTime: attempt.startTime,
      submissionTime: attempt.submissionTime,
      endTime: attempt.endTime,
    },
    responses: attempt.event.questions.map((q) => {
      const rec = answerMap.get(q.id);
      return {
        order: q.order,
        type: q.type,
        text: q.text,
        imageUrl: q.imageUrl,
        options: q.options.map((o) => o.text),
        correctAnswer: q.type === 'MCQ'
          ? q.options.find((o) => String(o.id) === q.correctAnswer)?.text ?? null
          : q.correctAnswer,
        participantAnswer: rec ? rec.answer : '',
        isCorrect: rec ? rec.isCorrect : false,
      };
    }),
    violations: attempt.violations.map((v) => ({
      type: v.type,
      details: v.details,
      createdAt: v.createdAt,
    })),
  });
});

// ---------- Violation logs ----------
router.get('/violations', async (_req, res) => {
  const logs = await prisma.violationLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 500,
    include: {
      attempt: { include: { user: true, event: true } },
    },
  });
  return res.json({
    logs: logs.map((l) => ({
      id: l.id,
      participant: l.attempt.user.name,
      participantId: l.attempt.user.participantId,
      event: l.attempt.event.name,
      type: l.type,
      details: l.details,
      createdAt: l.createdAt,
    })),
  });
});

// ---------- Settings ----------
router.get('/settings', async (_req, res) => {
  const access = await prisma.adminSetting.findUnique({ where: { key: 'participant_access_enabled' } });
  return res.json({ participantAccessEnabled: !access || access.value !== 'false' });
});

router.post('/settings/access', async (req, res) => {
  const enabled = req.body.enabled !== false;
  await prisma.adminSetting.upsert({
    where: { key: 'participant_access_enabled' },
    update: { value: String(enabled) },
    create: { key: 'participant_access_enabled', value: String(enabled) },
  });
  return res.json({ participantAccessEnabled: enabled });
});

// ---------- Live monitoring snapshot ----------
router.get('/live', async (_req, res) => {
  const attempts = await prisma.attempt.findMany({
    where: { status: { in: ['IN_PROGRESS', 'PAUSED'] } },
    include: { user: true, event: true },
    orderBy: { startTime: 'desc' },
  });
  const recentSubmissions = await prisma.attempt.findMany({
    where: { status: { in: ['SUBMITTED', 'AUTO_SUBMITTED', 'ADMIN_ENDED'] } },
    include: { user: true, event: true },
    orderBy: { submissionTime: 'desc' },
    take: 10,
  });
  return res.json({
    live: attempts.map((a) => ({
      attemptId: a.id,
      participant: a.user.name,
      participantId: a.user.participantId,
      event: a.event.name,
      status: a.status,
      startTime: a.startTime,
      violationsCount: a.violationsCount,
      remainingMs: Math.max(0, new Date(a.endTime).getTime() - Date.now()),
    })),
    recentSubmissions: recentSubmissions.map((a) => ({
      attemptId: a.id,
      participant: a.user.name,
      event: a.event.name,
      score: a.score,
      status: a.status,
      submissionTime: a.submissionTime,
    })),
  });
});

module.exports = router;
