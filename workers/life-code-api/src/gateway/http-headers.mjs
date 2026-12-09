// ==============================================================================
// Life Code OS — Centralized Production HTTP Security & CORS Headers
// Replaces duplicated response header blocks and removes phantom governance headers.
// ==============================================================================

export const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/lifecode\.iai\.one$/,
  /^https:\/\/universe\.iai\.one$/,
  /^https:\/\/[a-z0-9-]+\.iai\.one$/,
  /^https:\/\/life-code-os\.pages\.dev$/,
  /^https:\/\/[a-z0-9-]+\.life-code-os\.pages\.dev$/,
  /^http:\/\/127\.0\.0\.1(?::\d+)?$/,
  /^http:\/\/localhost(?::\d+)?$/,
];

export function isOriginAllowed(origin) {
  if (!origin || typeof origin !== "string") return false;
  if (origin.length > 256 || /[\u0000-\u001f\u007f]/.test(origin)) return false;
  return ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
}

export function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET,HEAD,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, Idempotency-Key, If-Match, X-Drain-Jobs, X-Ops-Token, X-Worker-Id, X-IAI-Federation-Token",
    "Access-Control-Expose-Headers": "ETag, Retry-After, X-Release-Status, X-Request-Id, X-Robots-Tag",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin, Authorization",
  };
  // Bearer token auth: never enable credentialed cookie CORS.
  if (origin && isOriginAllowed(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

export const STANDARD_SECURITY_HEADERS = Object.freeze({
  "cache-control": "no-store",
  pragma: "no-cache",
  expires: "0",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "permissions-policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=(), accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), screen-wake-lock=(), clipboard-read=(), clipboard-write=()",
  "cross-origin-resource-policy": "same-site",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-embedder-policy": "require-corp",
  "x-permitted-cross-domain-policies": "none",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  "x-dns-prefetch-control": "off",
  "x-robots-tag": "noindex, nofollow",
  "x-release-status": "HOLD",
});

export function buildJsonHeaders(request, corsFn = corsHeaders, extraHeaders = {}, contentType = "application/json; charset=utf-8") {
  return {
    "content-type": contentType,
    ...STANDARD_SECURITY_HEADERS,
    ...corsFn(request),
    ...extraHeaders,
  };
}
