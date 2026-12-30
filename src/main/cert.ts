// The server's own certificate, and connections that accept that one only. Trust comes from the fingerprint in the
// invitation, not from a certificate authority.
import crypto from 'node:crypto';
import tls from 'node:tls';

const der = (tag: number, ...parts: Buffer[]) => {
  const body = Buffer.concat(parts), n = body.length;
  return Buffer.concat([Buffer.from([tag, ...(n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255])]), body]);
};
const seq = (...parts: Buffer[]) => der(0x30, ...parts);
const ECDSA_SHA256 = seq(der(0x06, Buffer.from('2a8648ce3d040302', 'hex')));
const NAME = seq(der(0x31, seq(der(0x06, Buffer.from('550403', 'hex')), der(0x0c, Buffer.from('Intrigue server')))));
const utcTime = (iso: string) => der(0x17, Buffer.from(`${iso.slice(2).replace(/\D/g, '')}Z`));

/** Self-signed ECDSA P-256, valid over the whole range of UTCTime: a wrong clock never breaks the connection. */
export function makeCertificate() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const tbs = seq(
    der(0xa0, der(0x02, Buffer.from([2]))), // X.509 v3
    der(0x02, Buffer.concat([Buffer.from([1]), crypto.randomBytes(15)])), // positive serial number
    ECDSA_SHA256, NAME, seq(utcTime('2000-01-01T00:00:00'), utcTime('2049-12-31T23:59:59')), NAME,
    publicKey.export({ type: 'spki', format: 'der' }));
  const cert = seq(tbs, ECDSA_SHA256, der(0x03, Buffer.from([0]), crypto.sign('sha256', tbs, privateKey)));
  return {
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
    cert: `-----BEGIN CERTIFICATE-----\n${cert.toString('base64').match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`,
  };
}
const fingerprint = (raw: Buffer) => crypto.createHash('sha256').update(raw).digest('base64url');
export const certFingerprint = (pem: string) => fingerprint(new crypto.X509Certificate(pem).raw);

/** For http.request and ws: the socket is handed over, and so the key sent, only once the certificate matched. */
export const pinned = (pin: string) => ({ host, port }: { host?: string; port?: number | string }, done: (e: Error | null, s?: tls.TLSSocket) => void) => {
  const socket = tls.connect({ host, port: Number(port), rejectUnauthorized: false, timeout: 15e3 }), fail = (e: Error) => { socket.destroy(); done(e); };
  socket.once('error', fail);
  socket.once('timeout', () => fail(Object.assign(new Error('No answer'), { code: 'ETIMEDOUT' })));
  socket.once('secureConnect', () => {
    socket.off('error', fail); socket.setTimeout(0); socket.removeAllListeners('timeout');
    const raw = socket.getPeerCertificate().raw;
    if (raw && fingerprint(raw) === pin) done(null, socket); else { socket.destroy(); done(Object.assign(new Error('Another certificate'), { code: 'CERT_MISMATCH' })); }
  });
  return undefined as unknown as tls.TLSSocket;
};

/** `host:port#key.fingerprint`, what a teammate pastes to join. */
export interface Address { host: string; port: number; key: string; pin: string }
export const inviteOf = (a: Address) => `${a.host}:${a.port}#${a.key}.${a.pin}`;
export function readInvite(s: string): Address | null {
  const m = /^\s*(?:https:\/\/)?(\[[0-9a-f:.]+\]|[^\s:#/[\]]+):(\d{1,5})#([\w-]{20,})\.([\w-]{43})\s*$/i.exec(s), port = Number(m?.[2]);
  return m && port > 0 && port < 65536 ? { host: m[1], port, key: m[3], pin: m[4] } : null;
}
