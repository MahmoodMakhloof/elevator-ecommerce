import { NextRequest, NextResponse } from "next/server";

const USERNAME = process.env.ADMIN_BASIC_AUTH_USER;
const PASSWORD = process.env.ADMIN_BASIC_AUTH_PASS;

/** Length-independent comparison — never short-circuits on the first byte. */
function safeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  let diff = left.length ^ right.length;
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

const decodeBase64 = (value: string) => {
  if (typeof atob === "function") {
    return atob(value);
  }
  return Buffer.from(value, "base64").toString("utf-8");
};

export function middleware(request: NextRequest) {
  if (!USERNAME || !PASSWORD) {
    // Fail closed in production: an unconfigured gate must not silently
    // expose the admin panel. Locally the gate is simply disabled.
    if (process.env.NODE_ENV === "production") {
      return new NextResponse(
        "Admin gate not configured (set ADMIN_BASIC_AUTH_USER / ADMIN_BASIC_AUTH_PASS)",
        { status: 503 },
      );
    }
    return NextResponse.next();
  }

  const publicPaths = ["/healthz", "/_healthz", "/health", "/_health"];
  if (publicPaths.includes(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const header = request.headers.get("authorization");
  if (header) {
    const [scheme, encoded] = header.split(" ");

    if (scheme === "Basic" && encoded) {
      try {
        const credentials = decodeBase64(encoded).split(":");
        const [user, pass] = [credentials.shift(), credentials.join(":")];

        // Constant-time: `===` on a secret leaks its length and prefix
        // through timing. Cheap to avoid, so avoid it.
        if (safeEqual(user ?? "", USERNAME) && safeEqual(pass, PASSWORD)) {
          return NextResponse.next();
        }
      } catch (error) {
        // Ignore decoding errors and fall through to unauthorized response
      }
    }
  }

  return new NextResponse("Authentication required", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Admin", charset="UTF-8"',
    },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
