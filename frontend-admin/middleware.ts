import { NextRequest, NextResponse } from "next/server";

const USERNAME = process.env.ADMIN_BASIC_AUTH_USER;
const PASSWORD = process.env.ADMIN_BASIC_AUTH_PASS;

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

        if (user === USERNAME && pass === PASSWORD) {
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
