import type { Lesson } from '../../types/curriculum';
import { linearAlgebraLesson } from './linearAlgebra';
import { gradientDescentLesson } from './gradientDescent';
import { backpropagationLesson } from './backpropagation';
import { convolutionLesson } from './convolution';
import { selfAttentionLesson } from './selfAttention';
import { quantizationLesson } from './quantization';

export const LESSONS_BY_ID: Record<string, Lesson> = {
  [linearAlgebraLesson.id]: linearAlgebraLesson,
  [gradientDescentLesson.id]: gradientDescentLesson,
  [backpropagationLesson.id]: backpropagationLesson,
  [convolutionLesson.id]: convolutionLesson,
  [selfAttentionLesson.id]: selfAttentionLesson,
  [quantizationLesson.id]: quantizationLesson,
};

export const ALL_LESSONS: Lesson[] = Object.values(LESSONS_BY_ID);

export function getLessonById(id: string): Lesson | undefined {
  return LESSONS_BY_ID[id];
}
