import type { Lesson } from '../../types/curriculum';
import { linearAlgebraLesson } from './linearAlgebra';
import { gradientDescentLesson } from './gradientDescent';
import { backpropagationLesson } from './backpropagation';
import { selfAttentionLesson } from './selfAttention';
import { quantizationLesson } from './quantization';
import { CV_LESSONS } from './cv';
import { FOUNDATIONS_LESSONS } from './foundations';
import { NEURAL_NETWORKS_LESSONS } from './neuralNetworks';

const CORE_LESSONS: Lesson[] = [
  linearAlgebraLesson,
  gradientDescentLesson,
  backpropagationLesson,
  selfAttentionLesson,
  quantizationLesson,
  ...FOUNDATIONS_LESSONS,
  ...NEURAL_NETWORKS_LESSONS,
  ...CV_LESSONS,
];

export const LESSONS_BY_ID: Record<string, Lesson> = Object.fromEntries(
  CORE_LESSONS.map((lesson) => [lesson.id, lesson])
);

export const ALL_LESSONS: Lesson[] = Object.values(LESSONS_BY_ID);

export function getLessonById(id: string): Lesson | undefined {
  return LESSONS_BY_ID[id];
}
