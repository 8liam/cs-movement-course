import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { isIP } from 'node:net';
import { TLSSocket } from 'node:tls';
import { JSON_TYPE, TOKEN_HEADER } from '../lib/map-store/map-store.config';
import { ENDPOINT_TEXT, LOOPBACK_HOSTS } from './vite.config';

export interface Refusal {
  readonly status: 403 | 405 | 415;
  readonly message: string;
}

export interface GuardOptions {
  readonly token: string;
  /** `server.allowedHosts` of the project. */
  readonly allowedHosts: readonly string[] | true;
}

const V4_IN_V6 = '::ffff:';

function isLoopback(address: string | undefined): boolean {
  if (address === undefined) return false;
  const plain = address.startsWith(V4_IN_V6) ? address.slice(V4_IN_V6.length) : address;
  return plain === '::1' || (isIP(plain) === 4 && plain.startsWith('127.'));
}

/** `http://name:port` for a Host header, or null for one that is more or less than a name and a port. */
function urlOf(scheme: string, host: string): URL | null {
  const url = URL.parse(`${scheme}://${host}`);
  if (url === null || url.pathname !== '/' || `${url.username}${url.password}${url.search}${url.hash}` !== '') return null;
  return host.endsWith('/') ? null : url;
}

/** By the rule of Vite: a name that starts with a dot stands for itself and everything under it. */
function isAllowed(name: string, allowedHosts: GuardOptions['allowedHosts']): boolean {
  if (allowedHosts === true) return false;
  return allowedHosts.some((allowed) => {
    const wanted = allowed.toLowerCase();
    return wanted.startsWith('.') ? name === wanted.slice(1) || name.endsWith(wanted) : name === wanted;
  });
}

function isSame(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Says no to everyone but a page of this very server, opened on this computer. Each check stands alone:
 * the peer keeps out the network, the Host keeps out a foreign name that was pointed at this computer (DNS
 * rebinding), the Origin keeps out other sites in the same browser, and the token keeps out what is left.
 */
export function refusalOf(request: IncomingMessage, { token, allowedHosts }: GuardOptions): Refusal | null {
  const { headers, socket, method } = request;
  if (!isLoopback(socket.remoteAddress)) return { status: 403, message: ENDPOINT_TEXT.peer };

  const scheme = socket instanceof TLSSocket ? 'https' : 'http';
  const own = urlOf(scheme, headers.host ?? '');
  if (own === null) return { status: 403, message: ENDPOINT_TEXT.host };
  const isLocal = LOOPBACK_HOSTS.includes(own.hostname);
  if (!isLocal && !isAllowed(own.hostname, allowedHosts)) return { status: 403, message: ENDPOINT_TEXT.host };

  const origins = [own.origin];
  // The name of another host leads here through a proxy, and that may be the one that speaks https.
  if (!isLocal) origins.push(urlOf('https', headers.host ?? '')?.origin ?? own.origin);
  if (headers.origin === undefined || !origins.includes(headers.origin)) return { status: 403, message: ENDPOINT_TEXT.origin };

  const given = headers[TOKEN_HEADER];
  if (typeof given !== 'string' || !isSame(given, token)) return { status: 403, message: ENDPOINT_TEXT.token };
  if (method !== 'POST') return { status: 405, message: ENDPOINT_TEXT.method };
  const [type = ''] = (headers['content-type'] ?? '').split(';');
  return type.trim().toLowerCase() === JSON_TYPE ? null : { status: 415, message: ENDPOINT_TEXT.type };
}
