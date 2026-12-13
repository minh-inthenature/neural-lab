import type { Lesson } from '../../../types/curriculum';
import { matrixOperationsLesson } from './matrixOperations';
import { calculusLesson } from './calculus';
import { chainRuleLesson } from './chainRule';
import { probabilityStatisticsLesson } from './probabilityStatistics';
import { lossFunctionsLesson } from './lossFunctions';
import { optimizationLesson } from './optimization';

export {
  matrixOperationsLesson,
  calculusLesson,
  chainRuleLesson,
  probabilityStatisticsLesson,
  lossFunctionsLesson,
  optimizationLesson,
};

export const FOUNDATIONS_LESSONS: Lesson[] = [
  matrixOperationsLesson,
  calculusLesson,
  chainRuleLesson,
  probabilityStatisticsLesson,
  lossFunctionsLesson,
  optimizationLesson,
];
