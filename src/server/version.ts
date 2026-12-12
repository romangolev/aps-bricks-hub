export const APP_VERSION = '2026.12.0';
export const APP_COMMIT =
  process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? '';
