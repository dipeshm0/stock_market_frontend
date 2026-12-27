# Tickroom frontend

## Market simulation

Open the book icon in the workspace header. Search the pattern library, compare synthetic examples, advance a private practice replay or try a random exercise in a category. The chart uses the installed lightweight-charts library and locally calculated studies. A session review appears after an instructor releases completed exercises. There is no connection to a live broker.

Teachers can build scheduled sequences, save and clone classroom templates, trigger synthetic events and scan completed candles. Playback, step, restart, reset and replay remain in Market controls. To assess a sequence, open Create Examination and expand Scenario sequence and identification tasks. Load a template or completed replay. Students answer in Tasks from the examination terminal. Optional execution settings and holiday calendars are in the existing market profile forms.

The API and frontend must ship with matching contract revisions. The companion backend includes docs/SIMULATION.md, docs/REGISTRY.md and docs/SIMULATION-PROGRESS.md with the full guide, inventory, test results and limitations. Browser coverage is in e2e/simulation.spec.ts.

This directory is a standalone React, TypeScript, Vite and Tailwind application. Node.js 22.13.1 or a compatible newer LTS and npm are sufficient to build it. All commands here run in this directory. On Windows use `npm.cmd` if PowerShell blocks npm scripts.

## Install and run

```sh
npm install
# New checkout only, if .env is absent
cp .env.example .env
npm run dev
```

PowerShell users can use `Copy-Item .env.example .env` for the initial copy. Open http://localhost:5173 with a separately running Tickroom API. The UI waits for branding until the API is ready. Keep the browser and API on the same host name for local cookie delivery.

| Public build setting | Development | Production example |
| --- | --- | --- |
| VITE_API_URL | http://localhost:5000/api | https://api.example.org/api |
| VITE_SOCKET_URL | http://localhost:5000 | https://api.example.org |

The API URL includes `/api`. The socket URL is the origin alone. An HTTPS origin uses WSS for the WebSocket transport. Empty values use the current site's `/api` and `/socket.io/` paths. Vite embeds these values at build time. Rebuild after edits. Keep credentials and server secrets out of this application.

## Build and verify

```sh
npm ci
npm run build
npm run preview
npm run test
npm run lint
```

The build emits `dist/` and works offline after installation. Preview normally uses http://localhost:4173. Add this exact origin to the test API allowlist if using preview. Stop preview before using the same terminal for tests.

Unit tests cover chart indicators and the local protocol revision in `tests/contracts.json`. The source files under `src/contracts/` are local copies. Coordinate intentional changes with the API maintainer and update both manifests from the same reviewed files, using SHA-256 of UTF-8 text normalized to LF. The browser uses quotes from the server for display, charts and estimates. It never executes trades.

## Browser tests

Use a disposable Tickroom test API. These tests edit accounts and classroom data. Start the API fixture with its `npm run test:e2e` command and set the same fresh `TICKROOM_E2E_KEY` in both shells. The key is only for the disposable users. Keep it out of Vite variables. On Windows Playwright uses installed Chrome, or set `PW_CHANNEL=msedge`. On Linux install Chromium with `npx playwright install --with-deps chromium`.

```sh
# Set TICKROOM_E2E_KEY in this shell before running
npm run test:e2e
```

Playwright starts Vite at http://127.0.0.1:5187 and connects directly to `E2E_BACKEND_URL` (default http://127.0.0.1:4087). Use a fresh fixture for each full run. For a prebuilt site, set `E2E_FRONTEND_URL` in both test environments, build the site with the corresponding Vite URLs, and start that site separately. Both test hosts must be same-site.

## Static deployment

* **Cloudflare Pages** — Set the project root to this directory, the build command to `npm run build` and the output to `dist`. Configure the two production build variables above and attach the custom hostname `app.example.org`. [Pages provides SPA fallback](https://developers.cloudflare.com/pages/configuration/serving-pages/) when no top-level 404 page exists.
* **Vercel** — Use the Vite preset and the same settings. [SPA rewrites](https://vercel.com/docs/frameworks/frontend/vite) are in `vercel.json`.
* **Netlify** — `netlify.toml` defines the build, publish directory and [history fallback](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/). The two public URLs under `[context.production.environment]` override matching Netlify UI settings for production builds. When the API hostname changes, update both values there and rebuild. For a manual upload, supply those same build variables locally before building `dist/`.
* **Other hosts** — Serve assets directly and rewrite unknown navigation paths to `/index.html` with HTTP 200. Verify a direct visit and refresh at `/dashboard`.

Use the exact browser origin in the server's FRONTEND_URL. For Netlify and Render on separate sites, use the same HTTPS API host for both Vite variables. The production API uses [partitioned cookies](https://web.dev/articles/partitioned-cookies) for cross-site browser requests. For the widest browser support, use same-site HTTPS subdomains such as `https://app.example.org` and `https://api.example.org`.

For a same-origin Linux VPS, see `deploy/nginx.conf`. Set both Vite variables to empty strings before building, copy the contents of dist to /srv/tickroom, set the server name and certificate paths, and proxy to the local API. Nginx handles the WebSocket upgrade and SPA fallback. Keep port 5000 private behind the proxy.

## Troubleshooting

* After sign-out, the original application can remain on the workspace loading screen. Refresh the page to return to sign-in. The server session has already been revoked.
* A stalled welcome screen usually means the API or database is unavailable. Check the service's `/health`, the network response from `/api/settings` and the build variables.
* For sign-in or connection failures, check the exact protocol, hostname and port. Mixing localhost and 127.0.0.1 can prevent the browser from sending cookies. A proxy must pass the original Origin and support WebSocket upgrades.
* For a 404 after refresh, check the SPA fallback and confirm that `index.html` is at the published root.

[Terminal](examples/terminal.png) · [Account management](examples/accounts.png) · [Sample report](examples/report.pdf) · [Chart library license](public/charts-license.txt)

## Administrator data management

Open Settings → Data Management to see operational storage, batches, guided resets, backup and restore, and searchable reset history. This uses the existing API URL, session cookie and CSRF token. Never add a backup key to frontend configuration. The matching backend requires a dedicated database, an institute UUID and a private backup key. See docs/ADMIN-GUIDE.md and docs/DATA-MANAGEMENT.md in the backend repository. Run npm run test:data-browser from the sibling backend to run the disposable reset and settings browser tests.
