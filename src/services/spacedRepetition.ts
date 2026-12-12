import { db, type ReviewItemRecord } from '../db/database';
import { recordActivity, upsertReviewItem } from '../db/helpers';
import type { ReviewQuality, TopicCategory } from '../types/adaptive';

const DAY_MS = 24 * 60 * 60 * 1000;

export function computeNextReview(
  item: ReviewItemRecord,
  quality: ReviewQuality,
  now: number = Date.now()
): ReviewItemRecord {
  const qualityScore =
    quality === 'again' ? 1 : quality === 'hard' ? 3 : quality === 'good' ? 4 : 5;
  const passed = quality !== 'again';

  let repetitions = item.repetitions;
  let intervalDays = item.intervalDays;
  let easeFactor = item.easeFactor;

  if (qualityScore < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 3;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    if (quality === 'hard') {
      intervalDays = Math.max(1, Math.round(intervalDays * 0.7));
    } else if (quality === 'easy') {
      intervalDays = Math.round(intervalDays * 1.3);
    }
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    easeFactor + (0.1 - (5 - qualityScore) * (0.08 + (5 - qualityScore) * 0.02))
  );

  return {
    ...item,
    repetitions,
    intervalDays,
    easeFactor: Number(easeFactor.toFixed(2)),
    dueAt: now + intervalDays * DAY_MS,
    lastReviewedAt: now,
    lastPassed: passed,
    reviewCount: item.reviewCount + 1,
    passCount: item.passCount + (passed ? 1 : 0),
  };
}

export function getDueReviews(
  items: ReviewItemRecord[],
  now: number = Date.now()
): ReviewItemRecord[] {
  return items
    .filter((item) => item.dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt);
}

export function calculateRetentionRate(items: ReviewItemRecord[]): number | null {
  const reviewed = items.filter((i) => i.reviewCount > 0);
  if (reviewed.length === 0) return null;
  const totalReviews = reviewed.reduce((s, i) => s + i.reviewCount, 0);
  const totalPasses = reviewed.reduce((s, i) => s + i.passCount, 0);
  return Math.round((totalPasses / totalReviews) * 100);
}

export async function enqueueReviewItem(params: {
  id: string;
  sourceType: ReviewItemRecord['sourceType'];
  refId: string;
  title: string;
  prompt: string;
  answerText: string;
  explanation: string;
  topicCategory: TopicCategory;
  dueImmediately?: boolean;
}): Promise<void> {
  const existing = await db.reviewItems.get(params.id);
  const now = Date.now();
  if (existing) {
    // Only pull forward if dueImmediately and not already passed recently
    if (params.dueImmediately && existing.dueAt > now) {
      await db.reviewItems.update(params.id, {
        dueAt: now,
        repetitions: 0,
        intervalDays: 1,
      });
    }
    return;
  }

  await upsertReviewItem({
    id: params.id,
    sourceType: params.sourceType,
    refId: params.refId,
    title: params.title,
    prompt: params.prompt,
    answerText: params.answerText,
    explanation: params.explanation,
    topicCategory: params.topicCategory,
    intervalDays: 1,
    easeFactor: 2.5,
    repetitions: 0,
    dueAt: params.dueImmediately ? now : now + DAY_MS,
    reviewCount: 0,
    passCount: 0,
  });
}

export async function submitReviewGrade(
  item: ReviewItemRecord,
  quality: ReviewQuality
): Promise<ReviewItemRecord> {
  const updated = computeNextReview(item, quality);
  await upsertReviewItem(updated);
  await recordActivity('review', updated.refId, `Reviewed ${updated.title} (${quality})`);
  return updated;
}
