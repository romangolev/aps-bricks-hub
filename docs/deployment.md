# Deployment

The app deploys to Vercel as a static client plus one serverless function that runs the Express app.

## Vercel project

- Node: `package.json` pins `engines.node` to `24.x`.
- Build: `vercel.json` runs `npm run build` and serves `dist/web`.
- Deploys: Vercel deploys every branch except `main` from Git as a preview. Production comes only from the Release workflow after CI passes on `main` (see [development.md](development.md#release-process)), which needs the `VERCEL_TOKEN` repository secret.
- Function: `api/index.ts` exports the app and serves `/api`.
- Rewrites: `/api/(.*)` goes to the function, everything else to `/index.html` so client routes load.
- `createApp` sets `trust proxy` in production so the secure cookie works behind Vercel.
- Every `/api` call is one function invocation. A deep search is a crawl of one project and costs one invocation per folder, bounded at 400 folders (also 10,000 nodes and 90 seconds).

## Environment variables

Set these for Production and for Preview, with different values per environment (see [Credentials per environment](#credentials-per-environment)).

| Variable | Value |
|---|---|
| `SESSION_SECRET` | A long random string, different per environment. Not `change-me`. Changing it signs every user out |
| `APS_CLIENT_ID` | Client ID of the APS app for this environment |
| `APS_CLIENT_SECRET` | Client secret of the APS app for this environment. Production's secret is never set for Preview |
| `APS_CALLBACK_URL` | Production: `https://<host>/api/auth/callback`. Leave it unset in Preview, where the server uses the branch alias from `VERCEL_BRANCH_URL` |

Vercel ignores `MOCK_APS`, `VITE_MOCK_APS`, `PORT` and `STATIC_DIR`. Never put secrets in the repository, the docs or `vercel.json`.

A preview URL changes per deployment. With no Preview `APS_CALLBACK_URL`, each preview uses its own stable branch alias as the callback. Register a wildcard for those aliases in the APS app (see below) and open previews through the alias.

Sessions are sealed cookies, so the function needs no database. See [architecture.md](architecture.md#sessions).

### Credentials per environment

`APS_CLIENT_SECRET` is a write-capable credential. Anyone who holds it can ask Autodesk directly for `data:write`, `bucket:create` or `bucket:delete` tokens, bypassing every check in this server, and tokens already issued stay valid until they expire. The server never asks for those scopes, but it cannot stop someone holding the secret.

- Production holds the production APS app's secret, in the Production environment only.
- Preview deploys branch code, so it gets its own APS app (its own client ID and secret, with the preview callback wildcard) or no APS credentials at all. Never copy the production secret into Preview or Development.
- A local `.env` holds a development app's credentials, readable only by its owner (`chmod 600 .env`). It is gitignored; never commit it or paste it into docs, issues or logs.
- If a secret may have been read by anyone else, rotate it in the APS app first, then update the Vercel variable, then redeploy.

## Read-only invariant

Nothing the app runs may write to Autodesk. Every outbound call is a read, and the server enforces the scopes of every token it holds or hands out:

- **Signed-in users.** The authorize URL asks for `data:read viewables:read`. After the code exchange and after every refresh, the server reads the `scope` claim of the access token Autodesk returned and refuses any token with a scope outside `data:read` and `viewables:read` (or with no readable claim). A refused token is never stored: the callback redirects to `/?auth_error=upstream_error` and logs `sign-in failed: Token scopes are not read-only`, and a refused refresh ends the session. `/api/viewer/token` therefore only ever returns a token proven read-only.
- **App tokens** (`src/server/auth/appToken.ts`). The two-legged source accepts only a non-empty array of strings drawn from `bucket:read`, `viewables:read`, `data:read` and `data:read:urn:adsk.<printable ASCII, no *>`. Anything else throws `RefusedScopeError` before Autodesk is called or a cached token is returned.
- **Demo bucket.** The listing follows `next` only on `https://developer.api.autodesk.com/oss/v2/buckets/aps_bricks_demo/objects`, stops after 50 pages, and keeps only object ids under `urn:adsk.objects:os.object:aps_bricks_demo/`, so viewer tokens are scoped to those objects only. Thumbnails are served only for listed demo objects.
- **No Model Derivative jobs.** The app only reads manifests, metadata, properties and thumbnails.

A change that adds an outbound Autodesk call, or a route that uploads, deletes, changes a bucket or starts a translation, must add a test proving that no token for it can carry a non-read scope.

## Demo bucket

The public demo reads the app-owned OSS bucket `aps_bricks_demo` with a two-legged app token. The app never creates, configures or writes to it; uploads are done by the owner outside the app.

- Keep the bucket owned by the production APS app, with no permissions granted to other app keys and no signed URLs that allow writes. Its retention policy (`transient`, `temporary` or `persistent`) is the owner's choice and does not affect access.
- Record here, after each audit: owner app, retention policy, and which apps hold access. Last audit: not yet recorded.
- Anonymous demo use is bounded per server instance: 10 demo starts per minute per client IP, 120 demo thumbnails per minute per client IP, and at most 4 running plus 32 waiting thumbnail fetches on the shared app token (more answer 429). The limits are in memory, so each Vercel instance counts separately.

## Credential change checklist

Before changing `APS_CLIENT_ID` or `APS_CLIENT_SECRET` in any environment:

1. Confirm in the APS app settings which APIs the app can use and that the server's scopes are still `data:read viewables:read` for users and read scopes only for app tokens.
2. Confirm `aps_bricks_demo` is still owned by the production app, private, and has no unexpected grants.
3. Confirm Preview does not receive the production secret.
4. After a rotation, sign in on Production and open the demo to prove both flows still work.

## Installable metadata

`public/manifest.webmanifest` and the icons next to it (dark and light tab icons, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `favicon.ico`, and the in-app marks under `brand/`) are static files that `vite build` copies to `dist/web`. `index.html` links the manifest and sets a `theme-color` meta that the pre-paint script and `applyTheme` keep in step with the chosen theme. There is deliberately no service worker: the app is not offline-capable and nothing is cached for offline use.

## APS app setup

1. Sign in at https://aps.autodesk.com and create an application.
2. Choose **Traditional Web App**. The app uses the three-legged flow with a client secret.
3. Enable Data Management and Model Derivative. The server needs `data:read` and the viewer needs `viewables:read`; nothing else. APS lets a client with its secret request any scope, so the server enforces this itself (see [Read-only invariant](#read-only-invariant)).
4. Add one callback URL per environment. Each must match that environment's `APS_CALLBACK_URL` exactly, with no trailing slash:
   - `https://<production-host>/api/auth/callback`
   - `https://<preview-alias>/api/auth/callback`, or one wildcard that covers every preview alias, such as `https://*-<team-slug>.vercel.app/api/auth/callback`. APS allows a `*` only in the leftmost host label and only over HTTPS
   - `http://localhost:3000/api/auth/callback`
5. Copy the client ID and secret into the Vercel environment variables.

### ACC and BIM 360 Docs

An account administrator must add the app's Client ID as a custom integration in the account administration of Autodesk Docs or ACC. Without it, sign-in works but the account shows no hubs: the hubs route answers 403 with the code `app_not_provisioned`, and the no-hubs checklist shows the Client ID to copy into the integration. The checklist opens the setup guide (`src/web/setup/SetupGuide.tsx`) once on first sight, and Help, Setup guide reopens it. Personal hubs need no setup.

## CSP reports

The Content-Security-Policy is report-only with `report-uri /api/csp-report`. The route (`src/server/routes/csp.ts`) needs no sign-in, accepts bodies up to 8 KB and always answers 204.

Each valid report becomes one log line: `csp-report directive=<directive> blocked=<origin or keyword> path=</first-segment>`. Full URLs and cookies are never logged. Each instance logs at most 30 lines per minute. Search the function log for `csp-report` before enforcing the policy.

Thumbnails need no CSP change: they are same-origin `img` requests under `/api/thumbnails`, which `img-src 'self'` already allows, and `script-src` and `connect-src` are unchanged.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Autodesk shows "Request error" on sign-in | Wrong `APS_CLIENT_ID`, or the callback URL is not registered | Compare `APS_CALLBACK_URL` with the registered callback character by character |
| `/api/...` returns 500 and the log says `SESSION_SECRET is required in production` or `APS_CLIENT_ID and APS_CLIENT_SECRET are required` | Missing variables | Add them for that environment and redeploy |
| Back on the landing page after sign-in | Cookie not stored, or `SESSION_SECRET` changed | Use HTTPS and keep `SESSION_SECRET` stable |
| `/?auth_error=access_denied` | The user declined access | Sign in again |
| `/?auth_error=invalid_state` | The sign-in cookie was lost, for example sign-in started on another host | Start again from the host that receives the callback |
| `/?auth_error=upstream_error` | Code exchange or user lookup failed, Autodesk granted a scope beyond `data:read viewables:read`, or the session did not fit in the cookie | Try again. The log has a `sign-in failed` line; `Token scopes are not read-only` means the authorize request was changed to ask for more scopes |
| An auth `POST` answers 403 and the log says `auth post refused` | The request came from another site, or its `Origin`/`Referer` is not the app's own origin or `CLIENT_ORIGIN` | Open the app from its own host. In development, keep `CLIENT_ORIGIN` set to the Vite origin |
| Demo or thumbnails answer 429 | The per-instance demo limits were reached | Wait for the `Retry-After` seconds |
| The app says the session has ended | The 12 hour window ran out or the 7 day cap was reached | Use Sign in again in the banner |
| Signed in but no hubs | The account has not added the app as a custom integration (the hubs route answers 403 `app_not_provisioned`) | See ACC and BIM 360 Docs above, and copy the Client ID from the checklist |
| A model says it could not be loaded | The version is still translating, or the account has no access | Open another version, or retry later |
