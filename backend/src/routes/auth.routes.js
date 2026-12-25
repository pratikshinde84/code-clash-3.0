const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { signToken } = require('../lib/auth');

const router = express.Router();

// Participant login: name only.
router.post('/participant', async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    if (name.length < 2 || name.length > 60) {
      return res.status(400).json({ error: 'Please enter your full name (2-60 characters).' });
    }

    const access = await prisma.adminSetting.findUnique({
      where: { key: 'participant_access_enabled' },
    });
    if (access && access.value === 'false') {
      return res.status(403).json({ error: 'Registrations are currently closed by the admin.' });
    }

    const existing = await prisma.user.findFirst({ where: { name: { equals: name, mode: 'insensitive' } } });
    const user =
      existing ||
      (await prisma.user.create({
        data: {
          name,
          participantId: `CC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          role: 'PARTICIPANT',
        },
      }));

    const token = signToken({ sub: user.id, role: 'PARTICIPANT', pid: user.participantId, name: user.name });
    return res.json({
      token,
      user: { id: user.id, name: user.name, participantId: user.participantId },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Login failed. Try again.' });
  }
});

// Admin login: password validated against bcrypt hash in the database.
router.post('/admin', async (req, res) => {
  try {
    const password = req.body.password || '';
    const credential = await prisma.adminCredential.findUnique({ where: { username: 'admin' } });
    if (!credential) {
      return res.status(500).json({ error: 'Admin account is not configured. Run the seed script.' });
    }
    const ok = await bcrypt.compare(password, credential.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid admin password.' });
    const token = signToken({ sub: credential.id, role: 'ADMIN', name: 'Administrator' });
    return res.json({ token, admin: { name: 'Administrator' } });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Login failed. Try again.' });
  }
});

module.exports = router;
