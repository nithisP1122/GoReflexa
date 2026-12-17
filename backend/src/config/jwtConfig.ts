/**
 * Centralized JWT Secret Configuration
 *
 * Enforces that JWT_SECRET is explicitly configured in the backend environment.
 * Never falls back to a hardcoded/predictable secret and never logs secret values.
 */

const FORBIDDEN_DEFAULT_SECRETS = new Set([
  'goreflexa_super_secret_jwt_key_2026_xyz123!',
  'changeme',
  'secret',
  'your_jwt_secret',
  'jwt_secret',
]);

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
    raw.length < 16 ||
    raw.startsWith('<') ||
    raw.toLowerCase().startsWith('your_') ||
    raw.toLowerCase().includes('placeholder') ||
    FORBIDDEN_DEFAULT_SECRETS.has(raw.toLowerCase()) ||
    FORBIDDEN_DEFAULT_SECRETS.has(raw)
  ) {
    throw new JwtConfigurationError();
  }
  return raw;
};

export const assertJwtSecretConfigured = (): void => {
  getJwtSecret();
};
