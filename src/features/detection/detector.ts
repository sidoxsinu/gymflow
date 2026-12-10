import type { ObjectDetection } from '@tensorflow-models/coco-ssd';
import type { PersonBox } from '../occupancy/engine.js';

export interface PersonDetector { detect(video: HTMLVideoElement): Promise<PersonBox[]>; dispose(): void }
export async function loadDetector(): Promise<PersonDetector> {
  // Heavy dependencies load only on an explicit owner start, never on the member route.
  const tf = await import('@tensorflow/tfjs');
  try { if (!await tf.setBackend('webgl')) await tf.setBackend('cpu'); }
  catch { await tf.setBackend('cpu'); }
  await tf.ready();
  const coco = await import('@tensorflow-models/coco-ssd');
  const model: ObjectDetection = await coco.load({ base: 'lite_mobilenet_v2', modelUrl: '/api/model/model.json' });
  return {
    async detect(video) {
      const width = video.videoWidth; const height = video.videoHeight;
      if (!width || !height) throw new Error('Camera frame dimensions are not ready');
      // Retain borderline person evidence as UNKNOWN instead of falsely calling the zone empty.
      const predictions = await model.detect(video, 20, 0.35);
      return predictions.filter((item) => item.class === 'person' && item.score >= 0.35).map((item) => ({
        score: item.score,
        rect: { x: Math.max(0, Math.min(1, item.bbox[0] / width)), y: Math.max(0, Math.min(1, item.bbox[1] / height)),
          w: Math.max(0, Math.min(1 - Math.max(0, item.bbox[0] / width), item.bbox[2] / width)),
          h: Math.max(0, Math.min(1 - Math.max(0, item.bbox[1] / height), item.bbox[3] / height)) },
      }));
    },
    dispose: () => model.dispose(),
  };
}
