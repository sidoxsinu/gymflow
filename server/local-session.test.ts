import { describe, expect, it } from 'vitest';
import { isLocalOwnerRequest, memberUrls } from './local-session.js';

describe('automatic local owner boundary', () => {
  const local = { socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'localhost:8791', origin: 'http://localhost:8791', 'sec-fetch-site': 'same-origin' } };
  it('allows only loopback with exact localhost host and origin', () => {
    expect(isLocalOwnerRequest(local)).toBe(true);
    expect(isLocalOwnerRequest({ ...local, socket: { remoteAddress: '::ffff:127.0.0.1' } })).toBe(true);
    for (const remoteAddress of ['192.168.1.5', '10.0.0.1', '::ffff:192.168.1.5', undefined]) {
      expect(isLocalOwnerRequest({ ...local, socket: { remoteAddress }, headers: { ...local.headers, 'x-forwarded-for': '127.0.0.1' } })).toBe(false);
    }
    for (const host of ['evil.example:8791', 'localhost.evil.example', 'localhost@evil.example', '127.0.0.1.evil.example', '192.168.1.4:8791']) {
      expect(isLocalOwnerRequest({ ...local, headers: { host, origin: `http://${host}` } })).toBe(false);
    }
    for (const origin of [undefined, 'null', 'https://evil.example', 'http://localhost:1234']) {
      expect(isLocalOwnerRequest({ ...local, headers: { ...local.headers, origin } })).toBe(false);
    }
    expect(isLocalOwnerRequest({ ...local, headers: { ...local.headers, 'sec-fetch-site': 'cross-site' } })).toBe(false);
  });
  it('advertises deduplicated private IPv4 addresses without credentials', () => {
    const address = (ip: string, internal = false) => ({ address: ip, netmask: '255.255.255.0', family: 'IPv4' as const, mac: '00:00:00:00:00:00', internal, cidr: `${ip}/24` });
    expect(memberUrls(8791, { utun0: [address('10.1.2.3')], en0: [address('192.168.12.27')], en1: [address('192.168.12.27')], lo0: [address('127.0.0.1', true)], other: [address('8.8.8.8')] }))
      .toEqual(['http://192.168.12.27:8791/workout', 'http://10.1.2.3:8791/workout']);
  });
});
