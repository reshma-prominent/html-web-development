# SmartTag

MongoDB Atlas-backed synthetic prototype for the supplied SmartTag presentation.
The deployment follows the technology stack in the supplied presentation:

| Area | Setup |
|---|---|
| Planning / design | Existing presentation and HTML; Google Docs / Figma refinement is a separate design activity |
| Frontend | Existing HTML/CSS plus JavaScript; static build for Vercel |
| Backend | Node.js / Express on Render |
| Database | MongoDB Atlas, including officer sign-in |
| API testing | Importable Postman collection under `postman` |
| Version control | Git/GitHub-ready project with private files excluded |
| Domain | GoDaddy DNS connected to the Vercel frontend after deployment |

```text
Copied index.html -> Vercel HTTPS frontend
                        /api/* -> Render Express backend -> MongoDB Atlas
```

Vercel forwards `/api/*` server-side. The browser uses its own origin for sign-in,
so no database credentials or third-party cross-site session cookies are needed.

## Local development

Requires Node.js 22 or newer and access to your Atlas deployment.

```powershell
Set-Location 'C:\My Data\Reshma\HTML\SmartTag\SmartTag'
npm install --ignore-scripts
npm run configure
```

Edit the generated private `.env`. Set `MONGODB_URI` to your Atlas connection
string, URL-encoding special characters in the database password. Use a database
user with read/write access to `smarttag`, and allow this computer's public IP
in Atlas Network Access. Keep generated secrets private. Never commit `.env`.

```powershell
npm run seed
npm test
npm start
```

Open `http://127.0.0.1:3000`. Sign in with `SEED_OFFICER_ID` (initially `DEMO-07`)
and `SEED_OFFICER_PASSWORD` from your private `.env`. These are application
credentials, not the Atlas database username/password. No public sign-up is
provided for officer accounts.

Seeding is repeatable: it inserts missing records and does not reset existing
officer passwords or overwrite edited business records. Changing the seed
password after first seeding does not change an existing officer password.

## Database records

| Collection | Purpose |
|---|---|
| `officers` | Officer IDs, roles, active state and salted scrypt password hashes |
| `sessions` | Hashed random session tokens; eight-hour TTL checked on every request |
| `vehicles` | Five synthetic vehicles, FASTag IDs `DEMO-TAG-102` through `106` |
| `passages` | Recorded NH-48 checkpoint passages, with UTC dates displayed in IST |
| `insurancePolicies` | Synthetic coverage intervals, with exclusive end timestamps |
| `insuranceChecks` | Valid, Expired, No Matching Record and Unable to Verify examples |
| `cases` | Approved, pending-review, verification-required and dismissed cases |
| `fines` | One approved demo reference, `DEMO-E102`; no invented monetary amount |
| `notifications` | Mock delivery results and a queued-retry example |
| `auditLogs` | Synthetic workflow history and real demo-officer sign-in/sign-out events |
| `dashboardSnapshots` | Clearly labelled illustrative metrics from the presentation |

`DEMO-001` is approved in the current database, consistent with `DEMO-E102`.
Its earlier pending-review state is recorded in audit history. `DEMO-004` supplies
a separate pending-review example. Dashboard operational counts come from stored
records; the presentation's 1,240/48/12 figures are labelled illustrative.

Business screens are read-only. There is no live FASTag/insurance API,
notification delivery worker, payment collection or real enforcement integration.
Missing records and service failures never produce fines.

## Deploy Render + Vercel once, then open on other computers

1. Push the project to a private Git repository, excluding `.env`, `node_modules`
   and `portable`. Review staged files to ensure no credentials are included.
2. In Vercel, reserve/create a project to obtain its stable production frontend
   URL. Use the SmartTag project folder as its root. Do not expect login to work
   until the API rewrite is configured and Render is running.
3. In Render, create a Blueprint from that repository and its `render.yaml`.
   Select an available suitable plan; review pricing before enabling paid options.
4. Configure `MONGODB_URI` and `SEED_OFFICER_PASSWORD` as secret environment
   variables. For the already-seeded officer, retain its existing app password.
   Set `PUBLIC_APP_URL` to the exact Vercel frontend origin, such as
   `https://your-project.vercel.app`, without a trailing path.
   Session records persist in MongoDB across server restarts. Allow the service's
   documented outbound IP ranges in Atlas;
   do not open database access to all IPs merely to make deployment work.
5. Deploy Render. Startup performs the non-destructive seed and starts the server.
   `/health` confirms database reachability. Render supplies the public service
   URL shown in its dashboard.
6. On the authoring computer, configure both actual URLs:

   ```powershell
   npm run configure-hosting -- https://YOUR-FRONTEND.vercel.app https://YOUR-BACKEND.onrender.com
   ```

   This writes Vercel's `/api/*` rewrite and the public frontend URL in
   `app-config.js`. Commit these public configuration changes and redeploy Vercel.
   `vercel.json` builds only the whitelisted public files into `dist`; backend
   files and secrets are never deployed to the frontend. Frontend generation
   requires no third-party packages.
7. Test login and the Postman collection using the Vercel frontend URL. Keep
   production requests on that configured hostname. Preview deployment URLs are
   not authorized login origins.
8. Run `npm run export`. Copy **only the generated `portable` folder** to another computer. Opening
   its `index.html` redirects to the HTTPS app, where officer sign-in and MongoDB
   access work without installing Node.js on that computer.

The public hosting URL is not a secret. The exported folder must never contain
the database password, `.env`, backend code or `node_modules`. Do not copy the
entire development folder to users. Internet access, a running hosted service and
cookies are required. A free hosting plan may sleep when idle.

The hosted service must be deployed before the portable entry point can work;
there is deliberately no browser-side MongoDB connection or fake offline login.

## GoDaddy domain

After both services work, add your domain in Vercel's project settings. In
GoDaddy DNS, enter the exact records Vercel supplies and wait for domain/TLS
verification; do not guess DNS values. Use the chosen canonical HTTPS origin for
`PUBLIC_APP_URL` in Render and the frontend URL in `npm run configure-hosting`.
Redeploy and regenerate the portable folder. Configure alternative hostnames to
redirect to that canonical origin, keeping login cookies same-origin.

## Postman

Import `postman/SmartTag.postman_collection.json`. Set `baseUrl` to the Vercel
frontend URL, or `http://127.0.0.1:3000` for local work. Store `officerPassword`
privately in Postman (not in an exported/shared collection). Run sign-in first,
retain its cookie, then try the business reads and sign-out/access-rejection
requests.

## API

`POST /api/auth/login` takes `{ "officerId": "...", "password": "..." }`.
`GET /api/auth/me` returns the signed-in officer without a password hash.
`POST /api/auth/logout` invalidates the session.

Authenticated reads: `/api/vehicles?fastagId=DEMO-TAG-102`,
`/api/insurance?fastagId=DEMO-TAG-102`, `/api/cases`, `/api/fines`,
`/api/notifications`, `/api/dashboard`, `/api/audit`.

For JSON POST requests, send `Content-Type: application/json` and
`X-SmartTag-Request: 1`. Browser requests must be same-origin. For Postman, retain
the session cookie after login. Unknown officers, wrong passwords and disabled
officers cannot sign in.
