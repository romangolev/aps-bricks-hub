export const DEMO_BUCKET = 'aps_bricks_demo';

const DEMO_OBJECT_PREFIX = `urn:adsk.objects:os.object:${DEMO_BUCKET}/`;

export function isDemoObject(rawUrn: string): boolean {
  return rawUrn.startsWith(DEMO_OBJECT_PREFIX);
}
