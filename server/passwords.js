import { randomBytes, scrypt as deriveKey, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(deriveKey);

export async function hashPassword(password) {
    const salt = randomBytes(16).toString('hex');
    const key = await scrypt(password, salt, 64);
    return `scrypt$${salt}$${key.toString('hex')}`;
}

export async function verifyPassword(password, hash) {
    const [algorithm, salt, encoded] = String(hash).split('$');
    if (algorithm !== 'scrypt' || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(encoded)) return false;
    const candidate = await scrypt(password, salt, 64);
    return timingSafeEqual(candidate, Buffer.from(encoded, 'hex'));
}
