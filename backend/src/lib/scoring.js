const prisma = require('./prisma');
const { emitAdmin } = require('./emit');

/**
 * Grades a finished attempt inside a transaction.
 * statusOverride lets the caller mark attempts ended by time expiry or by admin.
 * Returns { score, correctCount, total }.
 */
async function gradeAttempt(attemptId, statusOverride) {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.attempt.findUnique({
      where: { id: attemptId },
      include: {
        user: true,
        event: { include: { questions: { orderBy: { order: 'asc' } } } },
        answers: true,
      },
    });
    if (!attempt) throw new Error('Attempt not found');

    const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
    let correctCount = 0;

    for (const question of attempt.event.questions) {
      const record = answerMap.get(question.id);
      const value = record ? record.answer : '';
      let isCorrect = false;
      if (value) {
        if (question.type === 'MCQ') {
          isCorrect = !!question.correctAnswer && value === question.correctAnswer;
        } else {
          // Exact-output grading: tolerant of letter case and repeated spaces
          // (so "1 1", "11" when expected "11", and "no"/"NO" all behave sanely),
          // while the spacing/format of the expected output must still match.
          const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
          isCorrect = !!question.correctAnswer && norm(value) === norm(question.correctAnswer);
        }
      }
      if (isCorrect) correctCount += 1;
      if (record) {
        await tx.participantAnswer.update({
          where: { id: record.id },
          data: { isCorrect },
        });
      }
    }

    const total = attempt.event.questions.length;
    const score = correctCount * 10;

    await tx.attempt.update({
      where: { id: attempt.id },
      data: {
        score,
        submissionTime: new Date(),
        status: statusOverride,
      },
    });

    emitAdmin('attempt:submitted', {
      attemptId: attempt.id,
      participant: attempt.user.name,
      event: attempt.event.key,
      score,
      correctCount,
      total,
      status: statusOverride,
      timeTakenSec: Math.round((Date.now() - attempt.startTime.getTime()) / 1000),
    });

    return { score, correctCount, total };
  });
}

module.exports = { gradeAttempt };
