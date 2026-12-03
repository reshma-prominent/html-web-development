import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
export const publicFiles = [
    'index.html', 'vehicle-identification.html', 'insurance-verification.html',
    'case-management.html', 'fine-management.html', 'notifications.html',
    'dashboard-audit.html', 'app-config.js', 'css', 'images', 'js'
];

export function validatePublicUrl(value) {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        throw new Error('Use the public HTTPS application origin only, without passwords, paths or query parameters.');
    }
    return url.origin;
}

export async function configureHosting(frontendUrl, backendUrl, directory = root) {
    const frontend = validatePublicUrl(frontendUrl);
    const backend = validatePublicUrl(backendUrl);
    if (frontend === backend) throw new Error('Provide separate Vercel frontend and Render backend URLs.');
    const file = new URL('vercel.json', directory);
    const deployment = JSON.parse(await readFile(file, 'utf8'));
    deployment.rewrites = [{ source: '/api/:path*', destination: `${backend}/api/:path*` }];
    await writeFile(file, JSON.stringify(deployment, null, 2) + '\n');
    await writeFile(new URL('app-config.js', directory), `window.SMARTTAG_APP_URL = ${JSON.stringify(frontend)};\n`);
    return frontend;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        if (process.argv[2] === 'set-hosting') {
            const frontend = await configureHosting(process.argv[3], process.argv[4]);
            console.log('Vercel API forwarding and the portable frontend URL are configured.');
            console.log(`Set PUBLIC_APP_URL=${frontend} in the Render environment, then deploy both services.`);
        } else if (process.argv[2] === 'set-url') {
            const origin = validatePublicUrl(process.argv[3]);
            await writeFile(new URL('app-config.js', root), `window.SMARTTAG_APP_URL = ${JSON.stringify(origin)};\n`);
            console.log('Public hosted URL configured. Run npm run export to prepare a safe shareable folder.');
        } else if (process.argv[2] === 'export') {
            const config = await readFile(new URL('app-config.js', root), 'utf8');
            const match = config.match(/^window\.SMARTTAG_APP_URL = ("[^"]+");$/m);
            if (!match) throw new Error('Configure the hosted URL with npm run set-url first.');
            validatePublicUrl(JSON.parse(match[1]));
            const destination = new URL('portable/', root);
            await mkdir(destination, { recursive: true });
            for (const name of publicFiles) {
                await cp(new URL(name, root), new URL(name, destination), { recursive: true });
            }
            console.log('Share the portable folder only. It contains no .env, backend or database credentials.');
            console.log('Open portable\\index.html on another computer to open the hosted SmartTag application.');
        } else {
            throw new Error('Configure hosting URLs, then run npm run export. See README.md.');
        }
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
