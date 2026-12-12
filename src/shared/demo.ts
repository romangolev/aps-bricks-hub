import { encodeBase64UrlText } from './urn.js';

export const DEMO_BUCKET = 'aps_bricks_demo';
export const DEMO_HUB_ID = 'demo-hub';
export const DEMO_PROJECT_ID = 'demo-project';
export const DEMO_FOLDER_ID = 'demo-folder';

export const DEMO_TRAIL = [DEMO_HUB_ID, DEMO_PROJECT_ID, DEMO_FOLDER_ID].map(
  encodeBase64UrlText,
);

const DEMO_OBJECT_PREFIX = `urn:adsk.objects:os.object:${DEMO_BUCKET}/`;

export function isDemoObject(rawUrn: string): boolean {
  return rawUrn.startsWith(DEMO_OBJECT_PREFIX);
}
