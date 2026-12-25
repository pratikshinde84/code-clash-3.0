require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// Guess-the-Output answer key uploaded by the organiser.
// Images live in ../frontend (one.png … five.png) and are copied into backend/uploads.
const OUTPUT_QUESTIONS = [
  { source: 'one.png', stored: 'q1.png', answer: '1 1', note: 'Enter inputs separated by spaces.' },
  { source: 'two.png', stored: 'q2.png', answer: '1 2 0', note: 'Enter inputs separated by spaces.' },
  { source: 'three.png', stored: 'q3.png', answer: '0 1 2', note: 'Enter inputs separated by spaces.' },
  { source: 'four.png', stored: 'q4.png', answer: '11', note: null },
  { source: 'five.png', stored: 'q5.png', answer: 'no', note: null },
];

const QUIZ_DESCRIPTION =
  'A fast-paced multiple-choice competition. Answer every question correctly to climb the leaderboard. One attempt per participant.';
const OUTPUT_DESCRIPTION =
  'Identify the exact output of the given programming code. Five questions, twenty minutes, precision is everything.';

const SAMPLE_QUIZ_QUESTIONS = [
  {
    text: 'What is the output of typeof null in JavaScript?',
    options: ['"null"', '"object"', '"undefined"', '"boolean"'],
    correctIndex: 1,
  },
  {
    text: 'Which HTTP status code means "Created"?',
    options: ['200', '201', '204', '301'],
    correctIndex: 1,
  },
  {
    text: 'In PostgreSQL, which command lists the tables in the current schema?',
    options: ['SHOW TABLES', '\\dt', 'LIST TABLES', 'SELECT * FROM tables'],
    correctIndex: 1,
  },
  {
    text: 'What does CSS stand for?',
    options: [
      'Computer Styled Sections',
      'Cascading Style Sheets',
      'Creative Style System',
      'Coded Style Syntax',
    ],
    correctIndex: 1,
  },
  {
    text: 'Which method converts a JSON string into a JavaScript object?',
    options: ['JSON.parse', 'JSON.stringify', 'JSON.object', 'JSON.decode'],
    correctIndex: 0,
  },
];

async function main() {
  // Admin credential
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || 'codeclash2026';
  await prisma.adminCredential.upsert({
    where: { username: 'admin' },
    update: { passwordHash: await bcrypt.hash(adminPassword, 10) },
    create: {
      username: 'admin',
      passwordHash: await bcrypt.hash(adminPassword, 10),
    },
  });

  // Events
  const outputPassword = process.env.OUTPUT_EVENT_INITIAL_PASSWORD || 'hackit2026';
  await prisma.event.upsert({
    where: { key: 'OUTPUT' },
    update: {},
    create: {
      key: 'OUTPUT',
      name: 'Guess the Output',
      description: OUTPUT_DESCRIPTION,
      durationMinutes: 20,
      passwordHash: await bcrypt.hash(outputPassword, 10),
      status: 'DISABLED',
    },
  });
  await prisma.event.upsert({
    where: { key: 'QUIZ' },
    update: {},
    create: {
      key: 'QUIZ',
      name: 'Quiz Competition',
      description: QUIZ_DESCRIPTION,
      durationMinutes: 20,
      status: 'DISABLED',
    },
  });

  // Settings
  await prisma.adminSetting.upsert({
    where: { key: 'participant_access_enabled' },
    update: {},
    create: { key: 'participant_access_enabled', value: 'true' },
  });
  await prisma.adminSetting.upsert({
    where: { key: 'quiz_marks_per_question' },
    update: {},
    create: { key: 'quiz_marks_per_question', value: '10' },
  });

  // Sample quiz questions (only when the quiz has none yet)
  const quizEvent = await prisma.event.findUnique({ where: { key: 'QUIZ' }, include: { questions: true } });
  if (quizEvent.questions.length === 0) {
    for (let i = 0; i < SAMPLE_QUIZ_QUESTIONS.length; i += 1) {
      const q = SAMPLE_QUIZ_QUESTIONS[i];
      const created = await prisma.question.create({
        data: {
          eventId: quizEvent.id,
          type: 'MCQ',
          text: q.text,
          order: i + 1,
        },
      });
      const optionIds = [];
      for (let j = 0; j < q.options.length; j += 1) {
        const opt = await prisma.questionOption.create({
          data: { questionId: created.id, text: q.options[j], order: j + 1 },
        });
        optionIds.push(opt.id);
      }
      await prisma.question.update({
        where: { id: created.id },
        data: { correctAnswer: String(optionIds[q.correctIndex]) },
      });
    }
  }

  // Guess-the-Output questions: copy images into backend/uploads and upsert rows
  const outputEvent = await prisma.event.findUnique({ where: { key: 'OUTPUT' } });
  const uploadsDir = path.join(__dirname, '..', 'uploads');
  const imagesDir = path.join(__dirname, '..', '..', 'frontend');
  fs.mkdirSync(uploadsDir, { recursive: true });
  for (let i = 0; i < OUTPUT_QUESTIONS.length; i += 1) {
    const q = OUTPUT_QUESTIONS[i];
    const src = path.join(imagesDir, q.source);
    const dest = path.join(uploadsDir, q.stored);
    const imageAvailable =
      fs.existsSync(src) ||
      fs.existsSync(dest) || // already shipped with the repo (backend/uploads)
      fs.existsSync(path.join(uploadsDir, q.source));
    if (fs.existsSync(src)) fs.copyFileSync(src, dest);
    const order = i + 1;
    const existing = await prisma.question.findUnique({
      where: { eventId_order: { eventId: outputEvent.id, order } },
    });
    if (!existing && !imageAvailable) continue; // nothing to create without an image
    await prisma.question.upsert({
      where: { eventId_order: { eventId: outputEvent.id, order } },
      update: {
        correctAnswer: q.answer,
        note: q.note,
        ...(imageAvailable ? { imageUrl: `/uploads/${q.stored}` } : {}),
      },
      create: {
        eventId: outputEvent.id,
        type: 'OUTPUT',
        order,
        imageUrl: `/uploads/${q.stored}`,
        correctAnswer: q.answer,
        note: q.note,
      },
    });
  }

  console.log('Seed completed.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
