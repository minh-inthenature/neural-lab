import type { Challenge } from '../types/challenge';
import type { AdaptiveDifficulty, MasteryEstimate } from '../types/adaptive';
import { getChallengeCategory } from './topicMapping';
import { getLocalDateKey } from '../db/helpers';
import { mapChallengeDifficultyToAdaptive } from '../services/adaptiveEngine';

/**
 * Deterministic 32-bit FNV-1a hash so the daily challenge remains identical
 * across reloads and offline sessions for a given local calendar date.
 */
export function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getDailyChallenge(
  challenges: Challenge[],
  dateKey: string = getLocalDateKey()
): Challenge {
  if (challenges.length === 0) {
    throw new Error('Challenge dataset must not be empty');
  }
  const index = hashDateKey(dateKey) % challenges.length;
  return challenges[index];
}

export function getAdaptiveDailyChallenge(params: {
  challenges: Challenge[];
  mastery: MasteryEstimate[];
  dateKey?: string;
  targetDifficulty: AdaptiveDifficulty;
  manualDifficulty?: AdaptiveDifficulty | 'Auto';
}): Challenge {
  const {
    challenges,
    mastery,
    dateKey = getLocalDateKey(),
    targetDifficulty,
    manualDifficulty = 'Auto',
  } = params;

  const effectiveDiff =
    manualDifficulty === 'Auto' ? targetDifficulty : manualDifficulty;

  const weakCategories = new Set(
    mastery.filter((m) => m.status === 'weak').map((m) => m.category)
  );
  const strongCategories = new Set(
    mastery.filter((m) => m.status === 'strong').map((m) => m.category)
  );

  // Prefer challenges matching desired difficulty and not already mastered
  let pool = challenges.filter(
    (c) =>
      mapChallengeDifficultyToAdaptive(c.difficulty) === effectiveDiff &&
      !strongCategories.has(getChallengeCategory(c.id))
  );

  // Narrow to weak categories if available in adaptive auto mode
  if (manualDifficulty === 'Auto' && weakCategories.size > 0) {
    const weakPool = pool.filter((c) => weakCategories.has(getChallengeCategory(c.id)));
    if (weakPool.length > 0) {
      pool = weakPool;
    }
  }

  if (pool.length === 0) {
    pool = challenges.filter(
      (c) => mapChallengeDifficultyToAdaptive(c.difficulty) === effectiveDiff
    );
  }
  if (pool.length === 0) {
    pool = challenges;
  }

  const index = hashDateKey(`${dateKey}:${effectiveDiff}`) % pool.length;
  return pool[index];
}
