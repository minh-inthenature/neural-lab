import type { Lesson } from '../../../types/curriculum';
import { imageTensorsLesson } from './imageTensors';
import { convPoolingLesson } from './convPooling';
import { classicResidualCnnsLesson } from './classicResidualCnns';
import { objectDetectionFoundationsLesson } from './objectDetectionFoundations';
import { modernDetectorsLesson } from './modernDetectors';
import { imageSegmentationLesson } from './imageSegmentation';
import { visionTransformersLesson } from './visionTransformers';
import { selfSupervisedVisionLesson } from './selfSupervisedVision';
import { visionLanguageOcrLesson } from './visionLanguageOcr';

export {
  imageTensorsLesson,
  convPoolingLesson,
  classicResidualCnnsLesson,
  objectDetectionFoundationsLesson,
  modernDetectorsLesson,
  imageSegmentationLesson,
  visionTransformersLesson,
  selfSupervisedVisionLesson,
  visionLanguageOcrLesson,
};

export const CV_LESSONS: Lesson[] = [
  imageTensorsLesson,
  convPoolingLesson,
  classicResidualCnnsLesson,
  objectDetectionFoundationsLesson,
  modernDetectorsLesson,
  imageSegmentationLesson,
  visionTransformersLesson,
  selfSupervisedVisionLesson,
  visionLanguageOcrLesson,
];
