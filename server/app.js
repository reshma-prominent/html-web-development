import { createHash, randomBytes, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { hashPassword, verifyPassword } from './passwords.js';
import { coverageAt } from './data.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const pages = [
    'vehicle-identification.html', 'insurance-verification.html', 'case-management.html',
    'fine-management.html', 'notifications.html', 'dashboard-audit.html'
];
const publicOfficer = ({ officerId, displayName, role }) => ({ officerId, displayName, role });
const sessionDigest = (req) => {
    const token = (req.headers.cookie || '').split(';').map((part) => part.trim())
        .find((part) => part.startsWith('smarttag.sid='))?.slice('smarttag.sid='.length);
    return /^[a-f0-9]{64}$/.test(token || '') ? createHash('sha256').update(token).digest('hex') : null;
};

export async function createApp({ db, production = false, publicUrl = '', loginLimit = 10 }) {
    const app = express();
    const dummyHash = await hashPassword(randomBytes(24).toString('hex'));
    app.disable('x-powered-by');
    if (production) app.set('trust proxy', 1);
    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'"],
                imgSrc: ["'self'"],
                connectSrc: ["'self'"],
                formAction: ["'self'"],
                upgradeInsecureRequests: production ? [] : null
            }
        }
    }));
    app.use(express.json({ limit: '8kb' }));
    app.use('/api', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
            const origin = req.get('origin');
            const expected = publicUrl ? new URL(publicUrl).origin : `${req.protocol}://${req.get('host')}`;
            if ((origin && origin !== expected) || req.get('X-SmartTag-Request') !== '1') {
                return res.status(403).json({ error: 'Request origin was not accepted.' });
            }
            if (!req.is('application/json')) return res.status(415).json({ error: 'Use application/json.' });
        }
        next();
    });

    const audit = (officerId, event) => db.collection('auditLogs').insertOne({
        eventId: randomUUID(), occurredAt: new Date(), reference: 'AUTH',
        actor: officerId, event, outcome: 'Success', isDemo: true, source: 'smarttag-app'
    });
    const requireOfficer = async (req, res, next) => {
        const digest = sessionDigest(req);
        const session = digest && await db.collection('sessions').findOne({ _id: digest, expires: { $gt: new Date() } });
        if (!session) return res.status(401).json({ error: 'Please sign in.' });
        const officer = await db.collection('officers').findOne({ officerId: session.officerId, active: true });
        if (!officer || !['officer', 'supervisor'].includes(officer.role)) {
            await db.collection('sessions').deleteOne({ _id: digest });
            return res.status(401).json({ error: 'Please sign in.' });
        }
        req.officer = publicOfficer(officer);
        next();
    };

    app.post('/api/auth/login', rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: loginLimit,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' }
    }), async (req, res) => {
        const { officerId, password } = req.body || {};
        if (typeof officerId !== 'string' || typeof password !== 'string'
            || !/^[A-Z0-9-]{3,32}$/.test(officerId.trim().toUpperCase())
            || password.length < 1 || password.length > 128) {
            return res.status(400).json({ error: 'Enter an officer ID and password.' });
        }
        const officer = await db.collection('officers').findOne({ officerId: officerId.trim().toUpperCase() });
        const valid = await verifyPassword(password, officer?.passwordHash || dummyHash);
        if (!valid || !officer?.active || !['officer', 'supervisor'].includes(officer.role)) {
            return res.status(401).json({ error: 'Invalid officer ID or password.' });
        }
        await audit(officer.officerId, 'Officer signed in');
        const previous = sessionDigest(req);
        if (previous) await db.collection('sessions').deleteOne({ _id: previous });
        const token = randomBytes(32).toString('hex');
        const maxAge = 8 * 60 * 60 * 1000;
        await db.collection('sessions').insertOne({
            _id: createHash('sha256').update(token).digest('hex'),
            officerId: officer.officerId,
            expires: new Date(Date.now() + maxAge)
        });
        res.cookie('smarttag.sid', token, { httpOnly: true, secure: production, sameSite: 'strict', maxAge });
        res.json({ officer: publicOfficer(officer) });
    });
    app.get('/api/auth/me', requireOfficer, (req, res) => res.json({ officer: req.officer }));
    app.post('/api/auth/logout', async (req, res) => {
        const digest = sessionDigest(req);
        const session = digest && await db.collection('sessions').findOne({ _id: digest });
        if (digest) await db.collection('sessions').deleteOne({ _id: digest });
        res.clearCookie('smarttag.sid', { httpOnly: true, secure: production, sameSite: 'strict' });
        if (session?.officerId) await audit(session.officerId, 'Officer signed out');
        res.json({ ok: true });
    });

    app.use('/api', requireOfficer);
    const identify = async (req, res, next) => {
        const fastagId = req.query.fastagId;
        if (typeof fastagId !== 'string' || !/^[A-Z0-9-]{3,64}$/.test(fastagId)) {
            return res.status(400).json({ error: 'Provide a valid FASTag identifier.' });
        }
        const vehicle = await db.collection('vehicles').findOne({ fastagId, isDemo: true }, { projection: { _id: 0 } });
        if (!vehicle) return res.status(404).json({ error: 'No matching demo vehicle was found.' });
        req.vehicle = vehicle;
        next();
    };
    app.get('/api/vehicles', identify, async (req, res) => {
        const passage = await db.collection('passages').findOne({ vehicleId: req.vehicle.vehicleId, isDemo: true }, {
            projection: { _id: 0 }, sort: { passedAt: -1 }
        });
        res.json({ vehicle: req.vehicle, passage });
    });
    app.get('/api/insurance', identify, async (req, res) => {
        const check = await db.collection('insuranceChecks').findOne({ vehicleId: req.vehicle.vehicleId, isDemo: true }, {
            projection: { _id: 0 }, sort: { checkedAt: -1 }
        });
        const passage = check && await db.collection('passages').findOne({ passageId: check.passageId, isDemo: true }, { projection: { _id: 0 } });
        const policy = check?.policyId && await db.collection('insurancePolicies').findOne({ policyId: check.policyId, isDemo: true }, { projection: { _id: 0 } });
        const outcome = !passage || check?.outcome === 'Unable to Verify' ? 'Unable to Verify' : coverageAt(policy, passage.passedAt);
        res.json({ vehicle: req.vehicle, passage: passage || null, policy: policy || null, check: check || null, outcome });
    });
    for (const [route, collection, sort] of [
        ['cases', 'cases', { caseId: 1 }],
        ['fines', 'fines', { issuedAt: -1 }],
        ['notifications', 'notifications', { attemptedAt: -1 }],
        ['audit', 'auditLogs', { occurredAt: -1 }]
    ]) {
        app.get(`/api/${route}`, async (req, res) => {
            const records = await db.collection(collection).find({ isDemo: true }, { projection: { _id: 0 } }).sort(sort).limit(100).toArray();
            res.json({ records });
        });
    }
    app.get('/api/dashboard', async (req, res) => {
        const [checks, pendingReview, approvedFines, snapshot, ...breakdown] = await Promise.all([
            db.collection('insuranceChecks').countDocuments({ isDemo: true }),
            db.collection('cases').countDocuments({ isDemo: true, status: 'Pending review' }),
            db.collection('fines').countDocuments({ isDemo: true }),
            db.collection('dashboardSnapshots').findOne({ snapshotId: 'PRESENTATION-2026-11-29', isDemo: true }, { projection: { _id: 0 } }),
            ...['Valid', 'Expired', 'No Matching Record', 'Unable to Verify'].map((outcome) => db.collection('insuranceChecks').countDocuments({ isDemo: true, outcome }))
        ]);
        res.json({ storedTotals: { checks, pendingReview, approvedFines }, insuranceResults: {
            valid: breakdown[0], expired: breakdown[1], noMatchingRecord: breakdown[2], unableToVerify: breakdown[3]
        }, presentationSnapshot: snapshot });
    });
    app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

    app.get('/health', async (req, res) => {
        await db.command({ ping: 1 });
        res.json({ status: 'ok' });
    });
    app.get('/app-config.js', (req, res) => {
        res.set('Cache-Control', 'no-store').type('application/javascript').send(`window.SMARTTAG_APP_URL = ${JSON.stringify(publicUrl)};\n`);
    });
    for (const directory of ['css', 'images', 'js']) {
        app.use(`/${directory}`, express.static(path.join(root, directory), { dotfiles: 'deny', index: false }));
    }
    app.get(['/', '/index.html'], (req, res) => {
        res.set('Cache-Control', 'no-store').sendFile(path.join(root, 'index.html'));
    });
    for (const page of pages) {
        app.get(`/${page}`, async (req, res) => {
            const digest = sessionDigest(req);
            const session = digest && await db.collection('sessions').findOne({ _id: digest, expires: { $gt: new Date() } });
            const officer = session && await db.collection('officers').findOne({ officerId: session.officerId, active: true });
            if (!officer || !['officer', 'supervisor'].includes(officer.role)) return res.redirect('/index.html');
            res.set('Cache-Control', 'no-store').sendFile(path.join(root, page));
        });
    }
    app.use((req, res) => res.status(404).send('Not found.'));
    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);
        if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON request.' });
        if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
        console.error(`Request failed (${error.name || 'Error'}).`);
        res.status(503).json({ error: 'Service unavailable. Check the backend connection and try again.' });
    });
    return app;
}
