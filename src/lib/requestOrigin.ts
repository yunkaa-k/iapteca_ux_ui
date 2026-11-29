/** Compare browser origin with the public HTTP authority, not Next's bind address. */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin');
  // Preserve non-browser clients; browser mutations supply Origin.
  if (origin === null) return true;
  try {
    const url = new URL(request.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    const host = request.headers.get('host');
    if (host !== null && (!host || /[\s/\\?#@%,]/.test(host))) return false;
    // Host is set by the browser's destination. Never trust X-Forwarded-Host
    // supplied by a client. Next may build request.url with 0.0.0.0 in dev.
    const expected = host === null ? url.origin : new URL(`${url.protocol}//${host}`).origin;
    return origin === expected;
  } catch {
    return false;
  }
}
