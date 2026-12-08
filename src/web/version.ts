/** Build-time values from vite.config.ts; undefined under Vitest. */
export const APP_VERSION =
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const APP_COMMIT =
  typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : 'dev';
