/**
 * Centralized JWT Secret Configuration
 *
 * Enforces that JWT_SECRET is explicitly configured in the backend environment.
 * Never falls back to a hardcoded/predictable secret and never logs secret values.
 */

const PLACEHOLDER_SECRETS = new Set([
  'changeme',
  'secret',
  'your_jwt_secret',
  'jwt_secret',
]);

const LEGACY_WEAK_SECRETS = new Set([
  'goreflexa_super_secret_jwt_key_2026_xyz123!',
]);

let warnedLegacySecret = false;

export class JwtConfigurationError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(
    message: string = 'Server authentication configuration error: JWT_SECRET must be configured with a strong secret.'
  ) {
    super(message);
    this.name = 'JwtConfigurationError';
    this.statusCode = 500;
    this.code = 'JWT_NOT_CONFIGURED';
  }
}

export const getJwtSecret = (): string => {
  const raw = (process.env.JWT_SECRET || '').trim();
  if (
    !raw ||
    raw.length < 8 ||
    raw.startsWith('<') ||
    raw.toLowerCase().startsWith('your_') ||
    raw.toLowerCase().includes('placeholder') ||
    PLACEHOLDER_SECRETS.has(raw.toLowerCase())
  ) {
    throw new JwtConfigurationError();
  }
  if (!warnedLegacySecret && (raw.length < 16 || LEGACY_WEAK_SECRETS.has(raw))) {
    warnedLegacySecret = true;
    console.warn(
      '[Security] JWT_SECRET is explicitly configured via environment variable using a legacy value; rotate to a fresh 32+ byte random secret during a planned maintenance window.'
    );
  }
  return raw;
};

export const assertJwtSecretConfigured = (): void => {
  getJwtSecret();
};
