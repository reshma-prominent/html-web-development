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

## Learning the plain JavaScript

The browser code uses **plain JavaScript**: no React, Angular, jQuery, TypeScript,
or frontend bundler. Forms, cards, labels, and table headings are in the HTML.
JavaScript reads input values, calls the backend, fills the empty elements, and
adds table rows for database records.

Start with `index.html` and `js/login.js`, then read
`vehicle-identification.html` and `js/vehicle-identification.js`.

### 1. How HTML loads a JavaScript file

For example, `vehicle-identification.html` includes:

```html
<script src="app-config.js" defer></script>
<script src="js/bootstrap.js" defer></script>
<script src="js/common.js" defer></script>
<script src="js/vehicle-identification.js" defer></script>
```

`src` gives the file location, relative to the HTML file. `defer` lets the browser
finish reading the HTML before running these scripts, in the order shown.
`common.js` must come before the page script because the page calls its functions.
These are ordinary script files, not JavaScript modules; their named functions
can be called by the scripts loaded after them.

### 2. How a form calls a function

The vehicle form has `id="vehicle-form"`. In `startVehiclePage()`, JavaScript
connects that form to the `findVehicle` function:

```javascript
document.getElementById('vehicle-form').addEventListener('submit', findVehicle);
```

`getElementById` finds the HTML element with that ID. `addEventListener` tells the
browser which function to run when the user submits the form, either by clicking
**Find vehicle** or pressing Enter. There is deliberately no inline `onclick`
code: events are connected in the external JavaScript files.

```javascript
async function findVehicle(event) {
    // See the actual file for the complete function.
}
```

`function` defines reusable instructions. Passing `findVehicle` without `()`
registers it for a later event; writing `findVehicle()` calls it immediately.
The page calls it once on startup to load the selected/default demo vehicle.
`event.preventDefault()` stops the form from navigating away or putting input
values in the URL.

### 3. Reading input and showing a result

```javascript
const fastagId = document.getElementById('fastag-id').value.trim().toUpperCase();
```

`.value` reads an input. `.trim()` removes spaces from either end.
`.toUpperCase()` changes letters to capitals. `const` holds a value that the
function does not reassign; `let` is used when a value needs to change.

The actual search then calls:

```javascript
const data = await requestApi('/api/vehicles?fastagId=' + encodeURIComponent(fastagId));
showVehicleDetails(data.vehicle, data.passage);
```

`encodeURIComponent` makes the input safe to include in a URL. `requestApi`,
defined in `js/common.js`, uses the browser's built-in `fetch` to call Express.
`async` and `await` let a function wait for the response without freezing the
page. `try` contains the operation; `catch` displays an error; `finally`
re-enables the button whether the request succeeded or failed.

Inside `showVehicleDetails`, this call fills an HTML placeholder:

```javascript
setText('vehicle-owner', vehicle.ownerName);
```

`setText` finds `<dd id="vehicle-owner"></dd>` and assigns its `textContent`.
Database values are displayed as text, not inserted as executable HTML.
`hidden = true` hides old results while a request is running or after it fails.

### 4. Login and database flow

```text
index.html login form
  -> submit event calls signInOfficer(event) in js/login.js
  -> reads Officer ID and password
  -> requestApi('/api/auth/login', 'POST', credentials)
  -> Express route in server/app.js
  -> verifies the officer's password hash in MongoDB
  -> creates a session and sends an HttpOnly cookie
  -> JavaScript opens vehicle-identification.html
```

The password is not hardcoded in JavaScript or saved in browser storage.
Subsequent API requests include the session cookie automatically. Each workspace
page calls `loadOfficer()` first. If the session has expired, the browser returns
to login. **Sign out** calls `signOutOfficer`, which revokes the server session.

### 5. Which file to read for each page

| HTML page | Plain JavaScript file | Main functions |
|---|---|---|
| `index.html` | `js/login.js` | `setupLoginPage`, `signInOfficer` |
| `vehicle-identification.html` | `js/vehicle-identification.js` | `startVehiclePage`, `findVehicle`, `showVehicleDetails` |
| `insurance-verification.html` | `js/insurance-verification.js` | `loadInsurance`, `showInsuranceDetails`, `getInsuranceAdvice` |
| `case-management.html` | `js/case-management.js` | `loadCases`, `showCases`, `showSelectedCase` |
| `fine-management.html` | `js/fine-management.js` | `loadFines`, `showFines`, `showSelectedFine` |
| `notifications.html` | `js/notifications.js` | `loadNotifications`, `showNotifications` |
| `dashboard-audit.html` | `js/dashboard-audit.js` | `loadDashboard`, `showDashboard`, `loadAuditHistory`, `showAuditHistory` |

`common.js` contains shared API, message, date, table-row, and sign-out functions.
For lists, a `for` loop visits each record; `document.createElement` makes a row,
cell, or dropdown option; `appendChild` places it in the existing HTML.
The case/fine dropdown's `change` event displays the selected record, without
writing a decision or issuing a fine.

`bootstrap.js` handles opening a copied HTML file, and `app-config.js` contains
only the public hosted URL. The `server` folder is still required: it is
server-side JavaScript running in Node.js, not code to load with an HTML script
tag. Browser JavaScript must never connect directly to MongoDB.

To try a change locally, follow **Local development** above, keep the server
running, edit the source HTML/JS, and refresh `http://127.0.0.1:3000`.
Edit source files, not generated `dist` files. Run `npm run build:frontend` to
regenerate the frontend deployment output after editing.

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
