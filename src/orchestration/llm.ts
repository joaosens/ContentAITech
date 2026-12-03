import {
  extractFailedGeneration,
  generateBridgePayload,
  validateBridgePayload,
} from '../engine_bridge/groqDirector';
import type { ContentItem, VideoScript } from '../types';

export { extractFailedGeneration };

export function validateVideoScript(raw: unknown): VideoScript {
  return validateBridgePayload(raw);
}

export async function generateVideoScript(item: ContentItem): Promise<VideoScript> {
  return generateBridgePayload(item);
}
