import type { Lesson } from '../../../types/curriculum';
import { perceptronLesson } from './perceptron';
import { mlpLesson } from './mlp';
import { activationFunctionsLesson } from './activationFunctions';
import { forwardPropagationLesson } from './forwardPropagation';
import { optimizersLesson } from './optimizers';
import { regularizationLesson } from './regularization';

export {
  perceptronLesson,
  mlpLesson,
  activationFunctionsLesson,
  forwardPropagationLesson,
  optimizersLesson,
  regularizationLesson,
};

export const NEURAL_NETWORKS_LESSONS: Lesson[] = [
  perceptronLesson,
  mlpLesson,
  activationFunctionsLesson,
  forwardPropagationLesson,
  optimizersLesson,
  regularizationLesson,
];
