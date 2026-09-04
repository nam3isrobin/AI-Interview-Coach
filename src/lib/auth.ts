import crypto from 'crypto';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CLOCK_SKEW_MS = 60 * 1000; // 60 seconds

export interface AdminSecrets {
  password: string;
  sessionSecret: string;
}

/**
 * Validates and retrieves server-side administrative secrets.
 * Throws a fail-fast Error if ADMIN_PASSWORD is missing or blank.
 */
export function getAdminSecrets(): AdminSecrets {
  const password = process.env.ADMIN_PASSWORD;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;

  if (!password || password.trim().length === 0) {
    throw new Error('[Security Config Error] ADMIN_PASSWORD must be configured in environment variables.');
  }

  // Derive or require a 32+ character session secret
  const effectiveSecret =
    sessionSecret && sessionSecret.trim().length >= 32
      ? sessionSecret.trim()
      : crypto.createHash('sha256').update(password + '_session_salt').digest('hex');

  return {
    password: password.trim(),
    sessionSecret: effectiveSecret,
  };
}

/**
 * Compares provided and expected passwords in constant time using SHA-256 digests
 * and crypto.timingSafeEqual to prevent side-channel timing attacks.
 */
export function verifyPassword(providedPassword: string, expectedPassword: string): boolean {
  if (!providedPassword || !expectedPassword || typeof providedPassword !== 'string' || typeof expectedPassword !== 'string') {
    return false;
  }

  // Pre-hashing with SHA-256 guarantees fixed 32-byte buffers to avoid RangeError and timing leaks
  const providedHash = crypto.createHash('sha256').update(providedPassword, 'utf8').digest();
  const expectedHash = crypto.createHash('sha256').update(expectedPassword, 'utf8').digest();

  return crypto.timingSafeEqual(providedHash, expectedHash);
}

/**
 * Creates a cryptographically signed, timestamped session token with 24-hour expiration.
 * Format: `${timestamp}.${nonce}.${signature}`
 */
export function createAdminSessionToken(sessionSecret: string): string {
  if (!sessionSecret) {
    throw new Error('[Security Config Error] Session secret must be provided to create session token.');
  }

  const timestamp = Date.now().toString();
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${timestamp}.${nonce}`;

  const signature = crypto
    .createHmac('sha256', sessionSecret)
    .update(payload)
    .digest('hex');

  return `${payload}.${signature}`;
}

/**
 * Verifies the structure, expiration, clock skew, and HMAC signature of an admin session token.
 */
export function verifyAdminSessionToken(token: string | undefined | null, sessionSecret: string): boolean {
  if (!token || typeof token !== 'string' || !sessionSecret) {
    return false;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }

  const [timestampStr, nonce, providedSignature] = parts;
  if (!timestampStr || !nonce || !providedSignature) {
    return false;
  }

  // Nonce must be 32 hex characters (16 bytes)
  if (!/^[0-9a-fA-F]{32}$/.test(nonce)) {
    return false;
  }

  // Signature must be 64 hex characters (32 bytes SHA-256)
  if (!/^[0-9a-fA-F]{64}$/.test(providedSignature)) {
    return false;
  }

  const timestamp = parseInt(timestampStr, 10);
  if (isNaN(timestamp)) {
    return false;
  }

  const now = Date.now();

  // Validate TTL expiration (older than 24 hours)
  if (now - timestamp > SESSION_TTL_MS) {
    return false;
  }

  // Validate clock skew (no more than 60s in the future)
  if (timestamp > now + MAX_CLOCK_SKEW_MS) {
    return false;
  }

  const payload = `${timestampStr}.${nonce}`;
  const expectedSignature = crypto
    .createHmac('sha256', sessionSecret)
    .update(payload)
    .digest('hex');

  const providedBuf = Buffer.from(providedSignature, 'hex');
  const expectedBuf = Buffer.from(expectedSignature, 'hex');

  if (providedBuf.length !== expectedBuf.length || providedBuf.length === 0) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}
