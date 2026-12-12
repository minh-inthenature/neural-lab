import { CHALLENGES } from '../data/challenges';
import { ALL_LESSONS } from '../data/lessons';
import {
  CHALLENGE_MISTAKE_TAG,
  getChallengeCategory,
  LESSON_TO_CATEGORY,
  TOPIC_PREREQUISITES,
} from '../data/topicMapping';
import type {
  ChallengeAttemptRecord,
  LessonProgressRecord,
  ReviewItemRecord,
} from '../db/database';
import {
  TOPIC_CATEGORIES,
  type AdaptiveDifficulty,
  type LearningRecommendation,
  type MasteryEstimate,
  type MasteryStatus,
  type MistakeInsight,
} from '../types/adaptive';
import type { ChallengeDifficulty } from '../types/challenge';
import { getDueReviews } from './spacedRepetition';

const MISTAKE_MESSAGES: Record<
  string,
  { message: string; route: string; label: string }
> = {
  tensor_dimensions: {
    message:
      'You frequently make mistakes involving tensor dimensions. Consider reviewing broadcasting and tensor reshaping.',
    route: '/practice/debug-tensor-reshape',
    label: 'Practice Tensor Shapes',
  },
  broadcasting: {
    message:
      'Repeated errors in NumPy axis broadcasting detected. Practice row-wise axis and keepdims alignment.',
    route: '/practice/debug-numpy-broadcast',
    label: 'Debug Broadcasting',
  },
  gradients_backprop: {
    message:
      'Gradient and chain-rule computations need reinforcement. Review local derivatives in Backpropagation.',
    route: '/learn/backpropagation',
    label: 'Review Backprop',
  },
  cnn_geometry: {
    message:
      'Spatial convolution and bounding-box geometry mistakes appeared multiple times. Try the interactive Convolution Lab.',
    route: '/learn?tab=visuals',
    label: 'Open Conv2D Visual',
  },
  numerical_stability: {
    message:
      'Numerical stability (e.g. log/exp overflow) tripped recent attempts. Practice stable Softmax.',
    route: '/practice/code-softmax',
    label: 'Practice Softmax',
  },
  quantization_math: {
    message:
      'Quantization scale and rounding bounds had repeated misses. Explore the Optimization simulator.',
    route: '/learn/quantization',
    label: 'Review Quantization',
  },
};

export function mapChallengeDifficultyToAdaptive(
  diff: ChallengeDifficulty
): AdaptiveDifficulty {
  if (diff === 'Easy') return 'Beginner';
  if (diff === 'Medium') return 'Intermediate';
  return 'Advanced';
}

export function recommendTargetDifficulty(
  attempts: ChallengeAttemptRecord[]
): AdaptiveDifficulty {
  if (attempts.length < 2) return 'Beginner';
  const recent = [...attempts]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 6);
  const passRate = recent.filter((a) => a.passed).length / recent.length;
  const avgHints =
    recent.reduce((sum, a) => sum + (a.hintsUsed ?? 0), 0) / recent.length;

  if (passRate >= 0.8 && avgHints <= 0.6 && recent.length >= 4) {
    return 'Advanced';
  }
  if (passRate >= 0.55) {
    return 'Intermediate';
  }
  return 'Beginner';
}

/**
 * Computes transparent rule-based mastery estimates across the 10 topic categories.
 * Note: Time spent is intentionally NOT treated as a direct measure of mastery.
 */
export function computeTopicMastery(
  lessonProgress: LessonProgressRecord[],
  attempts: ChallengeAttemptRecord[],
  reviewItems: ReviewItemRecord[]
): MasteryEstimate[] {
  const progressById = new Map(lessonProgress.map((p) => [p.lessonId, p]));

  return TOPIC_CATEGORIES.map((category) => {
    const categoryLessons = ALL_LESSONS.filter(
      (l) => LESSON_TO_CATEGORY[l.id] === category
    );
    const lessonsCompleted = categoryLessons.filter(
      (l) => progressById.get(l.id)?.status === 'completed'
    ).length;

    // Knowledge check accuracy for this category
    let kcTotal = 0;
    let kcCorrect = 0;
    for (const lesson of categoryLessons) {
      const rec = progressById.get(lesson.id);
      if (!rec) continue;
      for (const kc of lesson.knowledgeChecks) {
        const ans = rec.quizAnswers[kc.id];
        if (ans !== undefined) {
          kcTotal += 1;
          if (ans === kc.correctIndex) kcCorrect += 1;
        }
      }
    }

    // Challenge attempts for this category
    const catAttempts = attempts.filter(
      (a) => (a.topicCategory ?? getChallengeCategory(a.challengeId)) === category
    );
    const attemptsCount = catAttempts.length;
    const correctCount = catAttempts.filter((a) => a.passed).length;
    const hintRate =
      attemptsCount > 0
        ? catAttempts.filter((a) => a.hintsUsed > 0).length / attemptsCount
        : 0;

    // Review retention for this category
    const catReviews = reviewItems.filter(
      (r) => r.topicCategory === category && r.reviewCount > 0
    );
    const reviewRetention =
      catReviews.length > 0
        ? Math.round(
            (catReviews.reduce((s, r) => s + r.passCount, 0) /
              catReviews.reduce((s, r) => s + r.reviewCount, 0)) *
              100
          )
        : null;

    // Repeated mistake penalty
    const failedCount = attemptsCount - correctCount;
    const hasSignals =
      attemptsCount > 0 || lessonsCompleted > 0 || kcTotal > 0 || catReviews.length > 0;

    if (!hasSignals) {
      return {
        category,
        score: 0,
        status: 'unassessed',
        attemptsCount: 0,
        correctCount: 0,
        lessonsCompleted: 0,
        lessonsTotal: categoryLessons.length,
        hintRate: 0,
        reviewRetention: null,
        signalsSummary: 'No attempts yet',
      };
    }

    const components: Array<{ weight: number; value: number }> = [];

    if (attemptsCount > 0) {
      const challengeScore = Math.max(
        0,
        (correctCount / attemptsCount) * 100 - hintRate * 15 - Math.min(20, failedCount * 4)
      );
      components.push({ weight: 0.55, value: challengeScore });
    }

    if (kcTotal > 0) {
      components.push({ weight: 0.25, value: (kcCorrect / kcTotal) * 100 });
    }

    if (categoryLessons.length > 0) {
      components.push({
        weight: 0.2,
        value: (lessonsCompleted / categoryLessons.length) * 100,
      });
    }

    if (reviewRetention !== null) {
      components.push({ weight: 0.25, value: reviewRetention });
    }

    const totalWeight = components.reduce((s, c) => s + c.weight, 0);
    const score = Math.round(
      Math.max(
        0,
        Math.min(
          100,
          components.reduce((s, c) => s + c.value * c.weight, 0) / totalWeight
        )
      )
    );

    let status: MasteryStatus = 'developing';
    if (score < 50) status = 'weak';
    else if (score >= 78 && (attemptsCount >= 2 || lessonsCompleted >= 1)) status = 'strong';

    const summaryParts: string[] = [];
    if (attemptsCount > 0) summaryParts.push(`${correctCount}/${attemptsCount} challenges`);
    if (lessonsCompleted > 0)
      summaryParts.push(`${lessonsCompleted}/${categoryLessons.length} lessons`);
    if (reviewRetention !== null) summaryParts.push(`${reviewRetention}% review retention`);

    return {
      category,
      score,
      status,
      attemptsCount,
      correctCount,
      lessonsCompleted,
      lessonsTotal: categoryLessons.length,
      hintRate,
      reviewRetention,
      signalsSummary: summaryParts.join(' · ') || 'In progress',
    };
  });
}

export function detectRepeatedMistakes(
  attempts: ChallengeAttemptRecord[]
): MistakeInsight[] {
  const counts = new Map<string, number>();
  for (const att of attempts) {
    if (att.passed) continue;
    const tag = att.mistakeTag ?? CHALLENGE_MISTAKE_TAG[att.challengeId];
    if (!tag) continue;
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }

  const insights: MistakeInsight[] = [];
  for (const [tag, count] of counts.entries()) {
    if (count >= 2 && MISTAKE_MESSAGES[tag]) {
      insights.push({
        tag,
        count,
        message: MISTAKE_MESSAGES[tag].message,
        recommendedRoute: MISTAKE_MESSAGES[tag].route,
        recommendedLabel: MISTAKE_MESSAGES[tag].label,
      });
    }
  }
  return insights.sort((a, b) => b.count - a.count);
}

export function buildRecommendations(params: {
  mastery: MasteryEstimate[];
  lessonProgress: LessonProgressRecord[];
  attempts: ChallengeAttemptRecord[];
  reviewItems: ReviewItemRecord[];
  availableMinutes?: number;
}): LearningRecommendation[] {
  const { mastery, lessonProgress, attempts, reviewItems, availableMinutes = 15 } = params;
  const recs: LearningRecommendation[] = [];
  const masteryByCat = new Map(mastery.map((m) => [m.category, m]));
  const solvedIds = new Set(attempts.filter((a) => a.passed).map((a) => a.challengeId));
  const completedLessons = new Set(
    lessonProgress.filter((p) => p.status === 'completed').map((p) => p.lessonId)
  );

  // 1. Due Spaced Repetition reviews take top priority
  const due = getDueReviews(reviewItems);
  if (due.length > 0) {
    const first = due[0];
    recs.push({
      id: `rec-review-${first.id}`,
      title: `Review: ${first.title}`,
      reason: `${due.length} concept${due.length > 1 ? 's' : ''} due for spaced repetition reinforcement.`,
      actionLabel: 'Start Review',
      route: '/practice?tab=reviews',
      estimatedMinutes: 3,
      priority: 'high',
      kind: 'review',
      category: first.topicCategory,
    });
  }

  // 2. Weak areas & prerequisite checks (skip already strong categories)
  const weakCategories = mastery.filter((m) => m.status === 'weak');
  for (const weak of weakCategories.slice(0, 2)) {
    const prereqs = TOPIC_PREREQUISITES[weak.category] ?? [];
    const weakPrereq = prereqs.find((p) => {
      const m = masteryByCat.get(p);
      return m && m.status === 'weak';
    });

    if (weakPrereq) {
      const prereqLesson = ALL_LESSONS.find(
        (l) => LESSON_TO_CATEGORY[l.id] === weakPrereq
      );
      if (prereqLesson && prereqLesson.estimatedMinutes <= availableMinutes) {
        recs.push({
          id: `rec-prereq-${weakPrereq}`,
          title: `Prerequisite Review: ${prereqLesson.title}`,
          reason: `${weak.category} builds on ${weakPrereq} (${masteryByCat.get(weakPrereq)?.score ?? 0}% mastery).`,
          actionLabel: 'Review Lesson',
          route: `/learn/${prereqLesson.id}`,
          estimatedMinutes: prereqLesson.estimatedMinutes,
          priority: 'high',
          kind: 'prerequisite',
          category: weakPrereq,
        });
      }
    }

    const fixChallenge = CHALLENGES.find(
      (c) =>
        getChallengeCategory(c.id) === weak.category &&
        !solvedIds.has(c.id) &&
        c.estimatedMinutes <= availableMinutes
    );
    if (fixChallenge) {
      recs.push({
        id: `rec-weak-${fixChallenge.id}`,
        title: fixChallenge.title,
        reason: `Targeted practice for ${weak.category} (current mastery ${weak.score}%).`,
        actionLabel: 'Practice Now',
        route: `/practice/${fixChallenge.id}`,
        estimatedMinutes: fixChallenge.estimatedMinutes,
        priority: 'high',
        kind: 'challenge',
        category: weak.category,
      });
    }
  }

  // 3. Gradual difficulty progression on unassessed/developing topics (avoid 'strong' mastered concepts)
  const targetDiff = recommendTargetDifficulty(attempts);
  const nextChallenge = CHALLENGES.find((c) => {
    const cat = getChallengeCategory(c.id);
    const catStatus = masteryByCat.get(cat)?.status;
    if (catStatus === 'strong') return false;
    if (solvedIds.has(c.id)) return false;
    if (c.estimatedMinutes > availableMinutes) return false;
    return mapChallengeDifficultyToAdaptive(c.difficulty) === targetDiff;
  }) ??
    CHALLENGES.find((c) => {
      const cat = getChallengeCategory(c.id);
      return (
        masteryByCat.get(cat)?.status !== 'strong' &&
        !solvedIds.has(c.id) &&
        c.estimatedMinutes <= availableMinutes
      );
    });

  if (nextChallenge && !recs.some((r) => r.route.includes(nextChallenge.id))) {
    recs.push({
      id: `rec-next-${nextChallenge.id}`,
      title: nextChallenge.title,
      reason: `Matched to your ${targetDiff} pace within your ${availableMinutes}m window.`,
      actionLabel: 'Solve Challenge',
      route: `/practice/${nextChallenge.id}`,
      estimatedMinutes: nextChallenge.estimatedMinutes,
      priority: 'medium',
      kind: 'challenge',
      category: getChallengeCategory(nextChallenge.id),
    });
  }

  // 4. Uncompleted lesson within time budget
  const nextLesson = ALL_LESSONS.find(
    (l) =>
      !completedLessons.has(l.id) &&
      l.estimatedMinutes <= availableMinutes &&
      masteryByCat.get(LESSON_TO_CATEGORY[l.id])?.status !== 'strong'
  );
  if (nextLesson) {
    recs.push({
      id: `rec-lesson-${nextLesson.id}`,
      title: `Read: ${nextLesson.title}`,
      reason: `Short ${nextLesson.estimatedMinutes}-minute concept module in ${LESSON_TO_CATEGORY[nextLesson.id]}.`,
      actionLabel: 'Open Lesson',
      route: `/learn/${nextLesson.id}`,
      estimatedMinutes: nextLesson.estimatedMinutes,
      priority: 'normal',
      kind: 'lesson',
      category: LESSON_TO_CATEGORY[nextLesson.id],
    });
  }

  // 5. Fallback interactive visual lab if everything else is complete or budget is tiny
  if (recs.length === 0) {
    recs.push({
      id: 'rec-visual-lab',
      title: 'Explore Interactive DL Visual Labs',
      reason: 'Experiment with activations, convolution kernels, attention scaling, and quantization.',
      actionLabel: 'Open Visuals',
      route: '/learn?tab=visuals',
      estimatedMinutes: 5,
      priority: 'normal',
      kind: 'visual',
      category: 'Neural Networks',
    });
  }

  return recs.slice(0, 4);
}
