import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';

const TOKEN_TTL_MS = 1000 * 60 * 60 * 8;

// Sin AUTH_SECRET las sesiones se invalidan al reiniciar el servidor.
const secret = process.env.AUTH_SECRET || randomBytes(32).toString('hex');

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`;
}

export function isHashed(stored: string): boolean {
  return stored.startsWith('scrypt$');
}

/** Acepta también contraseñas antiguas en texto plano, que se migran al iniciar sesión. */
export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  if (!isHashed(stored)) return safeEqual(password, stored);
  const [, salt, hash] = stored.split('$');
  return safeEqual(scryptSync(password, salt, 64).toString('hex'), hash);
}

const sign = (body: string) => createHmac('sha256', secret).update(body).digest('base64url');

export function createToken(userId: number, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ id: userId, exp: now + TOKEN_TTL_MS })).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function readToken(token: string, now = Date.now()): number | null {
  const [body, signature] = token.split('.');
  if (!body || !signature || !safeEqual(signature, sign(body))) return null;
  try {
    const { id, exp } = JSON.parse(Buffer.from(body, 'base64url').toString());
    return typeof id === 'number' && exp > now ? id : null;
  } catch {
    return null;
  }
}

export const generateCode = () => randomInt(100000, 1000000).toString();
export const generateTemporaryPassword = () => randomBytes(9).toString('base64url');

export function escapeHtml(value: string): string {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, c => entities[c]);
}

/** Limita los intentos fallidos por clave dentro de una ventana de tiempo. */
export class AttemptLimiter {
  private attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(private max = 5, private windowMs = 1000 * 60 * 10) {}

  isBlocked(key: string, now = Date.now()): boolean {
    const entry = this.attempts.get(key);
    if (entry && entry.resetAt <= now) this.attempts.delete(key);
    return (this.attempts.get(key)?.count ?? 0) >= this.max;
  }

  fail(key: string, now = Date.now()): void {
    if (this.attempts.size > 10000) this.attempts.clear();
    const entry = this.attempts.get(key);
    if (!entry || entry.resetAt <= now) this.attempts.set(key, { count: 1, resetAt: now + this.windowMs });
    else entry.count++;
  }

  clear(key: string): void {
    this.attempts.delete(key);
  }
}
