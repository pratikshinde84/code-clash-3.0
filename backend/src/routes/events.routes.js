const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { authMiddleware, requireParticipant } = require('../lib/auth');
const { emitAdmin } = require('../lib/emit');

const router = express.Router();

function remainingMs(attempt) {
  if (attempt.status === 'PAUSED') {
    return attempt.pausedRemainingMs ?? 0;
  }
  if (!attempt.endTime) return 0;
  return Math.max(0, new Date(attempt.endTime).getTime() - Date.now());
}

function sanitizeEvent(event, questionCount) {
  return {
    key: event.key,
    name: event.name,
    description: event.description,
    durationMinutes: event.durationMinutes,
    status: event.status,
    questionCount,
    requiresPassword: event.key === 'OUTPUT',
  };
}

// Public list of events for the participant dashboard.
router.get('/', async (_req, res) => {
  const events = await prisma.event.findMany({ include: { _count: { select: { questions: true } } } });
  return res.json({ events: events.map((e) => sanitizeEvent(e, e._count.questions)) });
});

// Verify the Guess-the-Output event password before starting.
router.post('/output/verify', authMiddleware, requireParticipant, async (req, res) => {
  const event = await prisma.event.findUnique({ where: { key: 'OUTPUT' } });
  if (!event || !event.passwordHash) {
    return res.status(500).json({ error: 'Event is not configured.' });
  }
  const ok = await bcrypt.compare(req.body.password || '', event.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Incorrect event password.' });
  return res.json({ verified: true });
});

module.exports = { router, remainingMs, sanitizeEvent };
