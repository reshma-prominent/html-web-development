import { pathToFileURL } from 'node:url';
import { collectionKeys, demoData } from './data.js';
import { hashPassword } from './passwords.js';

export async function seedDatabase(db, officerId, password) {
    if (!/^[A-Z0-9-]{3,32}$/.test(officerId)) throw new Error('SEED_OFFICER_ID must contain 3-32 uppercase letters, digits or hyphens.');
    if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
        throw new Error('Set SEED_OFFICER_PASSWORD to 12-128 characters in the private environment.');
    }
    for (const [name, key] of Object.entries(collectionKeys)) {
        await db.collection(name).createIndex({ [key]: 1 }, { unique: true });
    }
    await db.collection('vehicles').createIndex({ fastagId: 1 }, { unique: true });
    await db.collection('vehicles').createIndex({ registrationNumber: 1 }, { unique: true });
    await db.collection('fines').createIndex({ caseId: 1 }, { unique: true });
    await db.collection('auditLogs').createIndex({ occurredAt: -1 });
    await db.collection('sessions').createIndex({ expires: 1 }, { expireAfterSeconds: 0 });

    await db.collection('officers').updateOne({ officerId }, { $setOnInsert: {
        officerId,
        displayName: 'SmartTag demo officer',
        role: 'officer',
        active: true,
        isDemo: true,
        passwordHash: await hashPassword(password),
        createdAt: new Date()
    } }, { upsert: true });

    for (const [name, records] of Object.entries(demoData(officerId))) {
        const key = collectionKeys[name];
        for (const record of records) {
            await db.collection(name).updateOne({ [key]: record[key] }, { $setOnInsert: record }, { upsert: true });
        }
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const { config, connectDatabase, reportError } = await import('./config.js');
    let client;
    try {
        const connection = await connectDatabase(config());
        client = connection.client;
        await seedDatabase(connection.db, process.env.SEED_OFFICER_ID || 'DEMO-07', process.env.SEED_OFFICER_PASSWORD);
        for (const name of Object.keys(collectionKeys)) {
            console.log(`${name}: ${await connection.db.collection(name).countDocuments()}`);
        }
        console.log('Synthetic data prepared. Existing records and officer passwords were not overwritten.');
        console.log('Sign-in: SEED_OFFICER_ID and SEED_OFFICER_PASSWORD in your private environment.');
    } catch (error) {
        reportError(error);
        process.exitCode = 1;
    } finally {
        await client?.close();
    }
}
