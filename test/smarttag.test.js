import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { createApp } from '../server/app.js';
import { coverageAt, demoData, collectionKeys } from '../server/data.js';
import { hashPassword, verifyPassword } from '../server/passwords.js';
import { seedDatabase } from '../server/seed.js';
import { configureHosting, validatePublicUrl } from '../server/portable.js';
import { buildFrontend } from '../server/build-frontend.js';

function memoryDatabase() {
    const records = new Map();
    const match = (row, filter) => Object.entries(filter).every(([key, value]) => {
        if (value && typeof value === 'object' && '$gt' in value) return row[key] > value.$gt;
        return row[key] === value;
    });
    const project = (row, options = {}) => {
        if (!row) return null;
        const copy = { ...row };
        for (const [key, included] of Object.entries(options.projection || {})) if (!included) delete copy[key];
        return copy;
    };
    return {
        records,
        command: async () => ({ ok: 1 }),
        collection(name) {
            if (!records.has(name)) records.set(name, []);
            const rows = records.get(name);
            return {
                createIndex: async () => {},
                updateOne: async (filter, update) => {
                    if (!rows.some((row) => match(row, filter))) rows.push({ ...update.$setOnInsert });
                },
                findOne: async (filter, options) => project(rows.find((row) => match(row, filter)), options),
                insertOne: async (record) => { rows.push({ ...record }); },
                deleteOne: async (filter) => {
                    const index = rows.findIndex((row) => match(row, filter));
                    if (index >= 0) rows.splice(index, 1);
                },
                countDocuments: async (filter = {}) => rows.filter((row) => match(row, filter)).length,
                find(filter = {}, options) {
                    let result = rows.filter((row) => match(row, filter)).map((row) => project(row, options));
                    return {
                        sort(order) {
                            const [key, direction] = Object.entries(order)[0];
                            result.sort((a, b) => a[key] < b[key] ? -direction : a[key] > b[key] ? direction : 0);
                            return this;
                        },
                        limit(count) { result = result.slice(0, count); return this; },
                        toArray: async () => result
                    };
                }
            };
        }
    };
}

const password = 'Synthetic-test-password-only!';
let db;
let server;
let base;

before(async () => {
    db = memoryDatabase();
    await seedDatabase(db, 'DEMO-07', password);
    const app = await createApp({ db, loginLimit: 100 });
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
    await new Promise((resolve) => server?.close(resolve));
});
async function post(route, body, cookie, origin) {
    return fetch(`${base}${route}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json', 'X-SmartTag-Request': '1',
            ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {})
        },
        body: JSON.stringify(body)
    });
}
async function login() {
    const response = await post('/api/auth/login', { officerId: 'DEMO-07', password });
    assert.equal(response.status, 200);
    return response.headers.get('set-cookie').split(';')[0];
}

test('passwords are salted, verifiable hashes rather than plaintext', async () => {
    const first = await hashPassword(password);
    assert.notEqual(first, await hashPassword(password));
    assert.equal(await verifyPassword(password, first), true);
    assert.equal(await verifyPassword('wrong', first), false);
    assert.equal(await verifyPassword(password, 'malformed'), false);
    assert.equal(first.includes(password), false);
});

test('coverage checks use passage time and the exclusive policy end boundary', () => {
    const policy = { validFrom: '2026-01-01T00:00:00Z', validUntil: '2027-01-01T00:00:00Z' };
    assert.equal(coverageAt(policy, policy.validFrom), 'Valid');
    assert.equal(coverageAt(policy, '2026-12-31T23:59:59Z'), 'Valid');
    assert.equal(coverageAt(policy, policy.validUntil), 'Expired');
    assert.equal(coverageAt(policy, '2025-12-01T00:00:00Z'), 'Unable to Verify');
    assert.equal(coverageAt(policy, 'bad timestamp'), 'Unable to Verify');
    assert.equal(coverageAt(null, policy.validFrom), 'No Matching Record');
    assert.equal(coverageAt({ ...policy, validFrom: null }, policy.validFrom), 'Unable to Verify');
});

test('seeding is idempotent and preserves existing passwords and decisions', async () => {
    const isolated = memoryDatabase();
    await seedDatabase(isolated, 'DEMO-07', password);
    const officer = isolated.records.get('officers')[0];
    const hash = officer.passwordHash;
    isolated.records.get('cases')[3].reason = 'A previously recorded decision';
    await seedDatabase(isolated, 'DEMO-07', 'A-different-long-password');
    assert.equal(isolated.records.get('officers').length, 1);
    assert.equal(officer.passwordHash, hash);
    assert.equal(isolated.records.get('cases').length, 4);
    assert.equal(isolated.records.get('cases')[3].reason, 'A previously recorded decision');
});

test('seeded enforcement has approved evidence and does not invent money or deliver notices', () => {
    const data = demoData('DEMO-07');
    for (const fine of data.fines) {
        const record = data.cases.find((entry) => entry.caseId === fine.caseId);
        assert.equal(record.status, 'Approved');
        assert.equal(record.evidenceVerified, true);
        assert.equal(fine.amount, null);
    }
    assert.ok(data.notifications.every((entry) => entry.deliveryEnabled === false));
    assert.equal(data.cases.find((entry) => entry.vehicleId === 'VEH-B').status, 'Needs verification');
});

test('all data APIs and workspace pages require sign-in; private files are never served', async () => {
    for (const route of ['/api/auth/me', '/api/cases', '/api/fines', '/api/notifications', '/api/dashboard', '/api/audit', '/api/vehicles?fastagId=DEMO-TAG-102']) {
        assert.equal((await fetch(`${base}${route}`)).status, 401, route);
    }
    const page = await fetch(`${base}/vehicle-identification.html`, { redirect: 'manual' });
    assert.equal(page.status, 302);
    for (const route of ['/.env', '/server/config.js', '/package.json', '/test/smarttag.test.js']) {
        assert.equal((await fetch(`${base}${route}`)).status, 404, route);
    }
});

test('login rejects invalid passwords, unknown or disabled officers and operator injection', async () => {
    const before = db.records.get('sessions')?.length || 0;
    const wrong = await post('/api/auth/login', { officerId: 'DEMO-07', password: 'wrong' });
    const unknown = await post('/api/auth/login', { officerId: 'UNKNOWN', password });
    assert.equal(wrong.status, 401);
    assert.deepEqual(await unknown.json(), await wrong.json());
    assert.equal((await post('/api/auth/login', { officerId: { $ne: null }, password })).status, 400);
    const officer = db.records.get('officers')[0];
    officer.active = false;
    assert.equal((await post('/api/auth/login', { officerId: 'DEMO-07', password })).status, 401);
    officer.active = true;
    assert.equal(db.records.get('sessions')?.length || 0, before);
});

test('sign-in stores only a hashed session token and logout revokes the database session', async () => {
    const cookie = await login();
    const token = cookie.split('=')[1];
    assert.ok(db.records.get('sessions').some((record) => record._id === createHash('sha256').update(token).digest('hex')));
    assert.ok(db.records.get('sessions').every((record) => record._id !== token));
    const response = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } });
    const data = await response.json();
    assert.deepEqual(Object.keys(data.officer).sort(), ['displayName', 'officerId', 'role']);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await post('/api/auth/logout', {}, cookie)).status, 200);
    assert.equal((await fetch(`${base}/api/cases`, { headers: { Cookie: cookie } })).status, 401);
});

test('expired sessions and arbitrary cookie values do not authenticate', async () => {
    const cookie = await login();
    const hash = createHash('sha256').update(cookie.split('=')[1]).digest('hex');
    db.records.get('sessions').find((row) => row._id === hash).expires = new Date(0);
    assert.equal((await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie } })).status, 401);
    assert.equal((await fetch(`${base}/api/auth/me`, { headers: { Cookie: 'smarttag.sid=forged' } })).status, 401);
});

test('cross-origin sign-in and missing request headers are rejected', async () => {
    assert.equal((await post('/api/auth/login', { officerId: 'DEMO-07', password }, null, 'https://other.invalid')).status, 403);
    assert.equal((await fetch(`${base}/api/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ officerId: 'DEMO-07', password })
    })).status, 403);
});

test('authenticated vehicle search and insurance return all four demo outcomes without new fines', async () => {
    const cookie = await login();
    const headers = { Cookie: cookie };
    const expected = ['Expired', 'No Matching Record', 'Valid', 'Expired', 'Unable to Verify'];
    const finesBefore = db.records.get('fines').length;
    for (let index = 0; index < expected.length; index++) {
        const response = await fetch(`${base}/api/insurance?fastagId=DEMO-TAG-${102 + index}`, { headers });
        assert.equal(response.status, 200);
        assert.equal((await response.json()).outcome, expected[index]);
    }
    assert.equal((await fetch(`${base}/api/vehicles?fastagId=UNKNOWN`, { headers })).status, 404);
    assert.equal((await fetch(`${base}/api/vehicles?fastagId[$ne]=x`, { headers })).status, 400);
    assert.equal(db.records.get('fines').length, finesBefore);
    const response = await fetch(`${base}/api/dashboard`, { headers });
    assert.deepEqual((await response.json()).storedTotals, { checks: 5, pendingReview: 1, approvedFines: 1 });
});

test('portable entry redirects only to a configured HTTPS application without contacting MongoDB', async () => {
    const script = await readFile(new URL('../js/bootstrap.js', import.meta.url), 'utf8');
    let redirected;
    runInNewContext(script, {
        window: { SMARTTAG_APP_URL: 'https://smarttag.example' },
        location: { protocol: 'file:', replace: (value) => { redirected = value; } },
        URL
    });
    assert.equal(redirected, 'https://smarttag.example/index.html');
    assert.throws(() => validatePublicUrl('http://smarttag.example'));
    assert.throws(() => validatePublicUrl('https://user:password@smarttag.example'));
    assert.throws(() => validatePublicUrl('https://smarttag.example/private'));
});

test('fresh seed contains unique stable keys and references only existing records', () => {
    const data = demoData('DEMO-07');
    for (const [name, records] of Object.entries(data)) {
        assert.equal(new Set(records.map((row) => row[collectionKeys[name]])).size, records.length);
    }
    for (const record of [...data.cases, ...data.passages, ...data.insuranceChecks, ...data.insurancePolicies, ...data.fines]) {
        assert.ok(data.vehicles.some((vehicle) => vehicle.vehicleId === record.vehicleId));
    }
});

test('hosting setup forwards same-origin API calls to Render and portable links to Vercel', async (t) => {
    const directory = await mkdtemp(path.join(tmpdir(), 'smarttag-hosting-test-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const url = pathToFileURL(directory + path.sep);
    await writeFile(new URL('vercel.json', url), JSON.stringify({ outputDirectory: 'dist', rewrites: [] }));
    await configureHosting('https://smarttag-demo.vercel.app', 'https://smarttag-demo.onrender.com', url);
    const deployment = JSON.parse(await readFile(new URL('vercel.json', url), 'utf8'));
    assert.deepEqual(deployment.rewrites, [{
        source: '/api/:path*', destination: 'https://smarttag-demo.onrender.com/api/:path*'
    }]);
    const script = await readFile(new URL('app-config.js', url), 'utf8');
    const context = { window: {} };
    runInNewContext(script, context);
    assert.equal(context.window.SMARTTAG_APP_URL, 'https://smarttag-demo.vercel.app');
    await assert.rejects(() => configureHosting('https://same.example', 'https://same.example', url));
});

test('Vercel build contains only public frontend files and excludes private configuration', async (t) => {
    const directory = await mkdtemp(path.join(tmpdir(), 'smarttag-build-test-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    await buildFrontend(pathToFileURL(directory + path.sep));
    const files = await readdir(directory);
    assert.ok(files.includes('index.html'));
    assert.ok(files.includes('app-config.js'));
    for (const name of ['.env', '.npmrc', 'server', 'test', 'node_modules', 'package.json']) {
        assert.equal(files.includes(name), false, name);
    }
});
