import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../.env', import.meta.url);
let content;
try {
    content = await readFile(file, 'utf8');
} catch (error) {
    if (error.code !== 'ENOENT') throw error;
    content = await readFile(new URL('../.env.example', import.meta.url), 'utf8');
}

for (const [name, length] of [['SEED_OFFICER_PASSWORD', 18]]) {
    const pattern = new RegExp(`^${name}=.*$`, 'm');
    if (!pattern.test(content)) content += `\n${name}=\n`;
    content = content.replace(new RegExp(`^${name}=\\s*$`, 'm'), `${name}=${randomBytes(length).toString('base64url')}`);
}

await writeFile(file, content, { mode: 0o600 });
console.log('Local .env prepared. Set MONGODB_URI there; keep this file private.');
console.log('The initial demo officer password is in SEED_OFFICER_PASSWORD. It was not printed.');
