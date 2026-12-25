const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { authMiddleware, requireParticipant } = require('../lib/auth');
const { emitAdmin } = require('../lib/emit');
const { gradeAttempt } = require('../lib/scoring');
const { remainingMs } = require('./events.routes');

const router = express.Router();

function buildPayload(attempt) {
  const answers = {};
  for (const a of attempt.answers) answers[a.questionId] = a.answer;
  return {
    attempt: {
      id: attempt.id,
      eventKey: attempt.event.key,
      eventName: attempt.event.name,
      status: attempt.status,
      startTime: attempt.startTime,
      endTime: attempt.endTime,
      serverTime: new Date().toISOString(),
      remainingMs: remainingMs(attempt),
      totalQuestions: attempt.event.questions.length,
      durationMinutes: attempt.event.durationMinutes,
    },
    questions: attempt.event.questions.map((q) => ({
      id: q.id,
      order: q.order,
      type: q.type,
      text: q.text,
      imageUrl: q.imageUrl,
      note: q.note,
      options: q.options.map((o) => ({ id: o.id, text: o.text, order: o.order })),
    })),
    answers,
  };
}

async function loadAttempt(id) {
  return prisma.attempt.findUnique({
    where: { id: Number(id) },
    include: {
      user: true,
      event: { include: { questions: { include: { options: true }, orderBy: { order: 'asc' } } } },
      answers: true,
    },
  });
}

// Check whether the participant already has an attempt in progress, for resume UI.
router.get('/current', authMiddleware, requireParticipant, async (req, res) => {
  const key = req.query.eventKey === 'QUIZ' ? 'QUIZ' : 'OUTPUT';
  const attempt = await prisma.attempt.findFirst({
    where: {
      userId: req.user.sub,
      status: { in: ['IN_PROGRESS', 'PAUSED'] },
      event: { key },
    },
  });
  return res.json({ attemptId: attempt ? attempt.id : null });
});

// Completion state for the participant dashboard (event done for this user?).
router.get('/status', authMiddleware, requireParticipant, async (req, res) => {
  const key = req.query.eventKey === 'QUIZ' ? 'QUIZ' : 'OUTPUT';
  const attempt = await prisma.attempt.findFirst({
    where: { userId: req.user.sub, event: { key } },
    orderBy: { startTime: 'desc' },
  });
  return res.json({
    attemptId: attempt && ['IN_PROGRESS', 'PAUSED'].includes(attempt.status) ? attempt.id : null,
    completed: !!attempt && ['SUBMITTED', 'AUTO_SUBMITTED', 'ADMIN_ENDED'].includes(attempt.status),
  });
});

// Start (or resume) an assessment attempt.
router.post('/start', authMiddleware, requireParticipant, async (req, res) => {
  try {
    const key = req.body.eventKey === 'QUIZ' ? 'QUIZ' : 'OUTPUT';
    const event = await prisma.event.findUnique({ where: { key } });
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    if (event.status !== 'ACTIVE') {
      return res.status(403).json({ error: 'This event is not active right now.' });
    }
    const questionCount = await prisma.question.count({ where: { eventId: event.id } });
    if (questionCount === 0) {
      return res.status(403).json({ error: 'No questions have been configured for this event yet.' });
    }

    if (key === 'OUTPUT') {
      if (!event.passwordHash) return res.status(500).json({ error: 'Event is not configured.' });
      const ok = await bcrypt.compare(req.body.password || '', event.passwordHash);
      if (!ok) return res.status(401).json({ error: 'Incorrect event password.' });
    }

    const completed = await prisma.attempt.findFirst({
      where: { userId: req.user.sub, eventId: event.id, status: { in: ['SUBMITTED', 'AUTO_SUBMITTED', 'ADMIN_ENDED'] } },
    });
    if (completed) {
      return res.status(409).json({ error: 'You have already completed this assessment.' });
    }

    const existing = await prisma.attempt.findFirst({
      where: {
        userId: req.user.sub,
        eventId: event.id,
        status: { in: ['IN_PROGRESS', 'PAUSED'] },
      },
      include: {
        event: { include: { questions: { include: { options: true }, orderBy: { order: 'asc' } } } },
        answers: true,
      },
    });
    if (existing) {
      return res.json(buildPayload(existing)); // resume after refresh/reconnect
    }

    const attempt = await prisma.attempt.create({
      data: {
        userId: req.user.sub,
        eventId: event.id,
        startTime: new Date(),
        endTime: new Date(Date.now() + event.durationMinutes * 60 * 1000),
        status: 'IN_PROGRESS',
      },
      include: {
        event: { include: { questions: { include: { options: true }, orderBy: { order: 'asc' } } } },
        answers: true,
      },
    });

    emitAdmin('attempt:started', {
      attemptId: attempt.id,
      participant: req.user.name,
      participantId: req.user.pid,
      event: key,
      startTime: attempt.startTime,
    });

    return res.json(buildPayload(attempt));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not start the assessment.' });
  }
});

// Fetch own attempt state (used for timer resync and resume).
router.get('/:id', authMiddleware, requireParticipant, async (req, res) => {
  const attempt = await loadAttempt(req.params.id);
  if (!attempt || attempt.userId !== req.user.sub) {
    return res.status(404).json({ error: 'Attempt not found.' });
  }
  return res.json(buildPayload(attempt));
});

// Auto-save an answer.
router.put('/:id/answers', authMiddleware, requireParticipant, async (req, res) => {
  const attempt = await loadAttempt(req.params.id);
  if (!attempt || attempt.userId !== req.user.sub) {
    return res.status(404).json({ error: 'Attempt not found.' });
  }
  if (attempt.status !== 'IN_PROGRESS') {
    return res.status(403).json({ error: 'This assessment is closed for modifications.' });
  }
  const question = attempt.event.questions.find((q) => q.id === Number(req.body.questionId));
  if (!question) return res.status(400).json({ error: 'Invalid question.' });

  // Server-side deadline validation; never trust the client timer.
  if (attempt.endTime && Date.now() > new Date(attempt.endTime).getTime()) {
    await gradeAttempt(attempt.id, 'AUTO_SUBMITTED');
    return res.status(403).json({ error: 'Time is up.', submitted: true });
  }

  const answer = String(req.body.answer ?? '').slice(0, 2000);
  await prisma.participantAnswer.upsert({
    where: { attemptId_questionId: { attemptId: attempt.id, questionId: question.id } },
    update: { answer },
    create: { attemptId: attempt.id, questionId: question.id, answer },
  });
  return res.json({ saved: true });
});

// Log a suspicious activity event (tab switch, blur, refresh, copy attempt...).
router.post('/:id/violation', authMiddleware, requireParticipant, async (req, res) => {
  const attempt = await loadAttempt(req.params.id);
  if (!attempt || attempt.userId !== req.user.sub) {
    return res.status(404).json({ error: 'Attempt not found.' });
  }
  const type = String(req.body.type || 'UNKNOWN').slice(0, 60);
  const details = String(req.body.details || '').slice(0, 500);
  await prisma.violationLog.create({ data: { attemptId: attempt.id, type, details } });
  await prisma.attempt.update({
    where: { id: attempt.id },
    data: { violationsCount: { increment: 1 } },
  });
  emitAdmin('violation', {
    attemptId: attempt.id,
    participant: attempt.user.name,
    participantId: attempt.user.participantId,
    event: attempt.event.key,
    type,
    details,
    at: new Date().toISOString(),
  });
  return res.json({ logged: true });
});

// Submit the assessment (manual or automatic on time expiry).
router.post('/:id/submit', authMiddleware, requireParticipant, async (req, res) => {
  const attempt = await loadAttempt(req.params.id);
  if (!attempt || attempt.userId !== req.user.sub) {
    return res.status(404).json({ error: 'Attempt not found.' });
  }
  if (attempt.status !== 'IN_PROGRESS') {
    return res.json({
      alreadySubmitted: true,
      attemptId: attempt.id,
      score: attempt.score ?? 0,
      correctCount: attempt.answers.filter((a) => a.isCorrect).length,
      total: attempt.event.questions.length,
      status: attempt.status,
    });
  }

  const expired =
    !!attempt.endTime && Date.now() > new Date(attempt.endTime).getTime();
  const auto = expired || req.body.auto === true;

  const result = await gradeAttempt(attempt.id, auto ? 'AUTO_SUBMITTED' : 'SUBMITTED');
  return res.json({
    attemptId: attempt.id,
    score: result.score,
    correctCount: result.correctCount,
    total: result.total,
    status: auto ? 'AUTO_SUBMITTED' : 'SUBMITTED',
  });
});

module.exports = router;
