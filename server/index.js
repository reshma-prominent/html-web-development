import { config, connectDatabase, reportError } from './config.js';
import { createApp } from './app.js';

let client;
try {
    const settings = config();
    const connection = await connectDatabase(settings);
    client = connection.client;
    const app = await createApp({
        db: connection.db,
        production: settings.production, publicUrl: settings.publicUrl
    });
    const server = app.listen(settings.port, settings.host, () => {
        console.log(`SmartTag is listening on ${settings.host}:${settings.port}. Database: ${settings.database}.`);
    });
    server.on('error', async () => {
        console.error('Could not start SmartTag. Check whether the configured port is in use.');
        await client.close();
        process.exitCode = 1;
    });
    for (const signal of ['SIGINT', 'SIGTERM']) {
        process.once(signal, () => {
            server.close(async () => { await client.close(); process.exit(0); });
            setTimeout(() => process.exit(1), 10000).unref();
        });
    }
} catch (error) {
    reportError(error);
    await client?.close();
    process.exitCode = 1;
}
