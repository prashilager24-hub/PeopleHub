/**
 * The person's public IP address for logs (sign-in events, sessions, User Locations).
 * Behind nginx / a load balancer / a tunnel, req.ip can be an internal hop (10.x, 172.16–31.x, 192.168.x). This reads
 * X-Forwarded-For from the right (the end our own proxies append to) and takes the first public address, then
 * X-Real-IP / CF-Connecting-IP, and only then req.ip.
 */
import net from 'net';
import type { Request } from 'express';

const norm = (s: string | undefined | null) => {
  if (!s) return null;
  let ip = s.trim();
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);            // IPv4 written as IPv6
  if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(ip)) ip = ip.replace(/:\d+$/, ''); // "1.2.3.4:5678"
  return net.isIP(ip) ? ip : null;
};

/** Private, loopback, link-local and carrier-grade NAT addresses: no location can be found for them */
export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number) as [number, number];
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
}

export function clientIp(req: Request): string | null {
  const xff = (req.get('x-forwarded-for') ?? '').split(',').map(norm).filter((x): x is string => !!x);
  for (let i = xff.length - 1; i >= 0; i--) if (!isPrivateIp(xff[i]!)) return xff[i]!;
  for (const h of ['x-real-ip', 'cf-connecting-ip']) { const v = norm(req.get(h)); if (v && !isPrivateIp(v)) return v; }
  return norm(req.ip) ?? norm(req.socket?.remoteAddress) ?? null;
}
