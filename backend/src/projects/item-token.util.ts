import { BadRequestException } from "@nestjs/common";
import { createCipheriv, createDecipheriv, createHash, createHmac } from "crypto";

/**
 * Opaque, project-scoped references to catalog items for pre-award payloads.
 *
 * Before a project is awarded the exact spec→item mapping is the platform's
 * matchmaking value (docs/BREAK-THE-SYSTEM-CASES.md, case 2). Masked payloads
 * used to keep the raw catalog `item.id` so BOM editing kept working — which
 * let a customer resolve the item on the public marketplace and buy around
 * the platform. These tokens keep BOM editing working without revealing ids:
 *
 * - `sealItemToken(projectId, itemId)` → `it1.<base64url>` (AES-256-GCM over
 *   `projectId:itemId`, key derived from JWT_SECRET). Stateless: nothing to
 *   store, nothing to expire, and the ciphertext is useless outside its
 *   project because decryption verifies the project id.
 * - `resolveItemRef(projectId, ref)` → raw item id. Accepts both tokens and
 *   raw UUIDs (admin tooling and revealed projects still use raw ids; a raw
 *   id sent by a client reveals nothing the client didn't already know).
 *
 * The IV is derived deterministically from the plaintext (SIV-style), so the
 * same item in the same project always produces the same token — the client
 * can compare "currently selected item" against matching candidates without
 * ever learning the underlying id. Distinct plaintexts get distinct IVs, so
 * GCM's IV-uniqueness requirement holds.
 */

const TOKEN_PREFIX = "it1.";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

let cachedKey: Buffer | null = null;

function key(): Buffer {
  if (!cachedKey) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      // jwt.config.ts already fails startup without a secret; this guard is
      // for direct util usage in tests.
      throw new Error("JWT_SECRET is required for item tokens");
    }
    cachedKey = createHash("sha256").update(`item-token:${secret}`).digest();
  }
  return cachedKey;
}

/** Test hook: reset the derived key when JWT_SECRET changes between tests. */
export function __resetItemTokenKey() {
  cachedKey = null;
}

export function sealItemToken(projectId: string, itemId: string): string {
  const plaintext = `${projectId}:${itemId}`;
  const iv = createHmac("sha256", key()).update(`iv:${plaintext}`).digest().subarray(0, IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return TOKEN_PREFIX + Buffer.concat([iv, tag, ciphertext]).toString("base64url");
}

export function isItemToken(ref: string): boolean {
  return typeof ref === "string" && ref.startsWith(TOKEN_PREFIX);
}

/**
 * Resolve a client-supplied item reference (token or raw id) to the raw
 * catalog item id. Throws 400 on a corrupted token or one minted for a
 * different project.
 */
export function resolveItemRef(projectId: string, ref: string): string {
  if (!isItemToken(ref)) return ref;

  try {
    const raw = Buffer.from(ref.slice(TOKEN_PREFIX.length), "base64url");
    const iv = raw.subarray(0, IV_LENGTH);
    const tag = raw.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
    const ciphertext = raw.subarray(IV_LENGTH + TAG_LENGTH);
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");

    const separator = plaintext.indexOf(":");
    const tokenProjectId = plaintext.slice(0, separator);
    const itemId = plaintext.slice(separator + 1);
    if (separator === -1 || tokenProjectId !== projectId || !itemId) {
      throw new Error("project mismatch");
    }
    return itemId;
  } catch {
    throw new BadRequestException("Invalid item reference for this project");
  }
}
