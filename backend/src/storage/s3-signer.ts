import { createHash, createHmac } from "crypto";

/**
 * AWS Signature Version 4 for S3-compatible object storage (Cloudflare R2,
 * AWS S3, Backblaze B2, MinIO). Hand-rolled so the backend needs no SDK: the
 * whole surface Montra uses is PUT, GET, HEAD, DELETE and presigned GET.
 * Verified against the examples in AWS's SigV4 documentation (see spec).
 */

export interface S3Credentials {
  accessKeyId: string;
  secretAccessKey: string;
  /** "auto" for R2. */
  region: string;
}

const sha256Hex = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data, "utf8").digest();

export const EMPTY_SHA256 = sha256Hex("");
export const UNSIGNED_PAYLOAD = "UNSIGNED-PAYLOAD";

/** RFC 3986 encoding as SigV4 wants it (everything but A-Z a-z 0-9 - _ . ~). */
export function rfc3986(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** Each path segment encoded once; slashes kept (S3 does not normalise paths). */
export function canonicalUri(pathname: string): string {
  return pathname
    .split("/")
    .map((seg) => rfc3986(decodeURIComponent(seg)))
    .join("/");
}

function canonicalQuery(params: URLSearchParams): string {
  return [...params.entries()]
    .map(([k, v]) => [rfc3986(k), rfc3986(v)] as const)
    .sort(([a, av], [b, bv]) => (a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
}

/** 2013-05-24T00:00:00Z → { amzDate: "20130524T000000Z", day: "20130524" } */
export function amzDates(now: Date) {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate, day: amzDate.slice(0, 8) };
}

function signingKey(secret: string, day: string, region: string, service: string): Buffer {
  return hmac(hmac(hmac(hmac(`AWS4${secret}`, day), region), service), "aws4_request");
}

function stringToSign(amzDate: string, scope: string, canonicalRequest: string): string {
  return ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
}

/**
 * Headers for a signed request: the given headers plus host, x-amz-date,
 * x-amz-content-sha256 and Authorization. Every given header is signed.
 */
export function signRequest(opts: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  payloadHash: string;
  creds: S3Credentials;
  now?: Date;
  service?: string;
}): Record<string, string> {
  const u = new URL(opts.url);
  const service = opts.service ?? "s3";
  const { amzDate, day } = amzDates(opts.now ?? new Date());
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(opts.headers ?? {})) headers[k.toLowerCase()] = String(v).trim().replace(/\s+/g, " ");
  headers.host = u.host;
  headers["x-amz-date"] = amzDate;
  headers["x-amz-content-sha256"] = opts.payloadHash;

  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join("");
  const signedHeaders = names.join(";");
  const canonicalRequest = [
    opts.method.toUpperCase(),
    canonicalUri(u.pathname),
    canonicalQuery(u.searchParams),
    canonicalHeaders,
    signedHeaders,
    opts.payloadHash,
  ].join("\n");
  const scope = `${day}/${opts.creds.region}/${service}/aws4_request`;
  const signature = createHmac("sha256", signingKey(opts.creds.secretAccessKey, day, opts.creds.region, service))
    .update(stringToSign(amzDate, scope, canonicalRequest))
    .digest("hex");

  const out: Record<string, string> = {};
  for (const n of names) if (n !== "host") out[n] = headers[n];
  out.authorization = `AWS4-HMAC-SHA256 Credential=${opts.creds.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return out;
}

/** A presigned URL (query-string auth), e.g. a short-lived link to a private file. */
export function presignUrl(opts: {
  method?: string;
  url: string;
  expiresSeconds: number;
  creds: S3Credentials;
  now?: Date;
  /** Extra query parameters to sign, e.g. response-cache-control. */
  query?: Record<string, string>;
  service?: string;
}): string {
  const u = new URL(opts.url);
  const service = opts.service ?? "s3";
  const { amzDate, day } = amzDates(opts.now ?? new Date());
  const scope = `${day}/${opts.creds.region}/${service}/aws4_request`;
  for (const [k, v] of Object.entries(opts.query ?? {})) u.searchParams.set(k, v);
  u.searchParams.set("X-Amz-Algorithm", "AWS4-HMAC-SHA256");
  u.searchParams.set("X-Amz-Credential", `${opts.creds.accessKeyId}/${scope}`);
  u.searchParams.set("X-Amz-Date", amzDate);
  u.searchParams.set("X-Amz-Expires", String(Math.max(1, Math.min(604800, Math.floor(opts.expiresSeconds)))));
  u.searchParams.set("X-Amz-SignedHeaders", "host");

  const canonicalRequest = [
    (opts.method ?? "GET").toUpperCase(),
    canonicalUri(u.pathname),
    canonicalQuery(u.searchParams),
    `host:${u.host}\n`,
    "host",
    UNSIGNED_PAYLOAD,
  ].join("\n");
  const signature = createHmac("sha256", signingKey(opts.creds.secretAccessKey, day, opts.creds.region, service))
    .update(stringToSign(amzDate, scope, canonicalRequest))
    .digest("hex");

  const query = canonicalQuery(u.searchParams);
  return `${u.origin}${canonicalUri(u.pathname)}?${query}&X-Amz-Signature=${signature}`;
}

export function payloadHash(body: Buffer | string | undefined): string {
  return body === undefined ? EMPTY_SHA256 : sha256Hex(body);
}
