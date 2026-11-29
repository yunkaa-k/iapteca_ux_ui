import { describe, expect, it } from 'vitest';
import { isSameOriginRequest } from '@/lib/requestOrigin';

const request = (origin?: string, host?: string, url = 'http://0.0.0.0:3000/api/orders', extra = {}) => new Request(url, { headers: { ...(origin === undefined ? {} : { origin }), ...(host === undefined ? {} : { host }), ...extra } });

describe('public request origin', () => {
  it.each(['localhost:3000', '127.0.0.1:3000', '192.168.50.145:3000', '[::1]:3000'])('accepts same-origin browser requests for %s despite the bind address', host => {
    expect(isSameOriginRequest(request(`http://${host}`, host))).toBe(true);
  });
  it('preserves requests without Origin and standard Request objects without Host', () => {
    expect(isSameOriginRequest(request())).toBe(true);
    expect(isSameOriginRequest(request('http://localhost:3000', undefined, 'http://localhost:3000/api/profile'))).toBe(true);
  });
  it.each(['https://elsewhere.example', 'http://localhost:3001', 'https://localhost:3000', 'null', 'http://localhost:3000/path'])('rejects foreign or invalid origin %s', origin => {
    expect(isSameOriginRequest(request(origin, 'localhost:3000'))).toBe(false);
  });
  it('uses Host rather than allowing the internal origin or spoofed forwarding headers', () => {
    expect(isSameOriginRequest(request('http://0.0.0.0:3000', 'localhost:3000'))).toBe(false);
    expect(isSameOriginRequest(request('https://elsewhere.example', 'localhost:3000', undefined, { 'x-forwarded-host': 'elsewhere.example', 'x-forwarded-proto': 'https' }))).toBe(false);
  });
  it.each(['localhost:3000@evil.example', 'localhost:3000/path', 'localhost:3000,evil.example', 'local%68ost:3000'])('rejects malformed authority %s', host => {
    expect(isSameOriginRequest(request('http://localhost:3000', host))).toBe(false);
  });
});
