import { cp, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { publicFiles } from './portable.js';

const root = new URL('../', import.meta.url);

export async function buildFrontend(destination = new URL('dist/', root)) {
    await mkdir(destination, { recursive: true });
    for (const name of publicFiles) {
        await cp(new URL(name, root), new URL(name, destination), { recursive: true });
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await buildFrontend();
    console.log('Static Vercel frontend prepared in dist. No server files, environment files or credentials were copied.');
}
