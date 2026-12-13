/**
 * Password policy for NEW passwords (registration, reset, change, admin-created
 * accounts). Existing users are never forced to change: login does not check
 * the length, only the stored hash (SEC-10).
 */
export const PASSWORD_MIN_LENGTH = 10;

/** bcrypt work factor for every newly written hash. Old cost-10 hashes still verify. */
export const BCRYPT_COST = 12;
