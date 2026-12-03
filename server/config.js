import dotenv from 'dotenv';
import { MongoClient } from 'mongodb';
import { validatePublicUrl } from './portable.js';

dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true });

export function config() {
    const uri = process.env.MONGODB_URI || '';
    if (!uri.startsWith('mongodb+srv://') || /<[^>]+>/.test(uri)) {
        throw new Error('Set a complete MONGODB_URI in the private .env file or hosting environment.');
    }
    const publicUrl = process.env.PUBLIC_APP_URL || process.env.RENDER_EXTERNAL_URL || '';
    return {
        uri,
        database: process.env.MONGODB_DB || 'smarttag',
        production: process.env.NODE_ENV === 'production',
        host: process.env.HOST || '127.0.0.1',
        port: Number(process.env.PORT || 3000),
        publicUrl: publicUrl ? validatePublicUrl(publicUrl) : ''
    };
}

export async function connectDatabase(settings) {
    const client = new MongoClient(settings.uri, {
        serverSelectionTimeoutMS: 15000,
        connectTimeoutMS: 15000,
        appName: 'SmartTag'
    });
    try {
        await client.connect();
        const db = client.db(settings.database);
        await db.command({ ping: 1 });
        return { client, db };
    } catch (error) {
        await client.close();
        throw error;
    }
}

export function reportError(error) {
    if (error.name?.startsWith('Mongo') || error.code?.startsWith?.('E')) {
        console.error(`Database/network operation failed (${error.code || error.name}). Check the Atlas database user, IP access list and connection string.`);
    } else {
        console.error(error.message);
    }
}
