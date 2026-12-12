# BIM Showcase Hub

A browser workspace for Autodesk Platform Services (APS) models. Sign in with Autodesk, browse your hubs, open one or many models in the Autodesk Viewer, and read their properties as tables, charts and exports.

![A Revit model with Summary and Dashboard](docs/images/model.png)

## What it does

**Find models.** Documents shows your hubs, projects, folders and versions, with Pinned and Recent, thumbnails, a deep search across unopened folders and the state of each version's translation.

**Open several at once.** Each model opens in its own viewer tab, or up to 16 open together in one combined scene, aligned by shared coordinates. Saved model sets reopen a group in one click, and a share link opens the same models for anyone with access to them.

![Several models in one combined viewer](docs/images/combined.png)

**Read the properties.** Summary counts elements by any properties, Dashboard turns them into charts and KPIs, and Properties shows the selected element. Each pane works on all models or one, and on all, selected, visible or isolated elements or a saved selection set. Revit and IFC models get their own default columns.

**Work in the viewer.** Paint elements, color them by a property, save viewpoints and selection sets, and search elements by property.

**Export.** Excel, CSV and JSON from the property rows; GLB and IFC from the geometry. Long exports run in the Task Center.

**Arrange the workspace.** Every pane can be moved, tabbed, floated, collapsed or opened more than once, and the layout is saved per browser. On narrow screens the panes stack. Dark and light themes, a command palette (Ctrl or Cmd+K) and English, German, Spanish and Russian.

![Light theme](docs/images/model-light.png)

The screenshots show sample models from a real Autodesk account.

## Quick start

Requires Node 24.

```bash
npm install
npm run dev:mock
```

Open http://localhost:5173. Mock mode signs you in as a fake user and serves fixture data, so no Autodesk account is needed.

For real data, create an APS app, copy `.env.example` to `.env`, fill it in and run `npm run dev`. See [development](docs/development.md#environment-variables) and [deployment](docs/deployment.md#aps-app-setup).

## Scripts

| Script                    | What it does                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`             | Express server and Vite (port 5173)                                                  |
| `npm run dev:mock`        | Same, with mock data and a mock viewer                                               |
| `npm run build`           | Type-check, build the web app and the server                                         |
| `npm start`               | Run the compiled server                                                              |
| `npm test`                | Vitest                                                                               |
| `npm run lint` / `format` | Biome check / fix                                                                    |
| `npm run typecheck`       | TypeScript for server and web                                                        |
| `npm run e2e:*`           | Camoufox end-to-end scripts, see [development](docs/development.md#end-to-end-tests) |

## Project layout

```
api/          Vercel function entry
docs/         Guides and screenshots
e2e/          Camoufox end-to-end scripts (Python)
scripts/      Release tooling
src/server/   Express app: config, auth, data, routes, mock data
src/shared/   Types shared by server and web
src/web/      React app
DESIGN.md     Design tokens and rules
GLOSSARY.md   Terms used in the code and docs
```

## Guides

- [Architecture](docs/architecture.md): server, sessions, client modules, viewer adapter
- [Development](docs/development.md): setup, environment, tests, end-to-end scripts, releases
- [Deployment](docs/deployment.md): Vercel and APS app setup
- [Layout](docs/layout.md): the dock, panes and persistence
- [Extensions](docs/extensions.md): add a tool, pane, command or setting
- [Design system](docs/design-system.md): tokens, themes, viewer styling
- [UX roadmap](docs/ux-roadmap.md): planned work

## License

MIT. See [LICENSE](LICENSE).
