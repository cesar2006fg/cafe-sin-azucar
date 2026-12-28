// Avisos push sin contenido: solo se guarda la dirección anónima que asigna el navegador.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const HOSTS = /^(fcm\.googleapis\.com|[\w.-]+\.push\.services\.mozilla\.com|[\w.-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;
const MAX = 5000;

export function createPush(dir, contact) {
  const file = path.join(dir, 'avisos.json'), keyFile = path.join(dir, 'vapid.json');
  if (!fs.existsSync(keyFile)) {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    fs.writeFileSync(keyFile, JSON.stringify(privateKey.export({ format: 'jwk' })), { mode: 0o600 });
  }
  const jwk = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
  const privateKey = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
  const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
  const subject = /^[^\s@]+@[^\s@]+$/.test(contact || '') ? `mailto:${contact}` : 'mailto:avisos@example.com';

  const list = new Set(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
  const save = () => list.size ? fs.writeFileSync(file, JSON.stringify([...list])) : fs.rmSync(file, { force: true });

  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  function token(origin) {
    const body = `${b64({ typ: 'JWT', alg: 'ES256' })}.${b64({ aud: origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`;
    return `${body}.${crypto.sign('sha256', Buffer.from(body), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
  }
  async function send(endpoint, ttl) {
    const res = await fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { TTL: String(ttl), Urgency: 'high', Authorization: `vapid t=${token(new URL(endpoint).origin)}, k=${publicKey}` },
    });
    if (res.status === 404 || res.status === 410) list.delete(endpoint); // Ya no existe: se olvida.
    else if (!res.ok) throw new Error(`HTTP ${res.status}`);
  }

  return {
    publicKey,
    count: () => list.size,
    add(endpoint) {
      let u; try { u = new URL(endpoint); } catch { return false; }
      if (u.protocol !== 'https:' || u.port || u.username || !HOSTS.test(u.hostname) || endpoint.length > 1000) return false;
      if (!list.has(endpoint)) { if (list.size >= MAX) return false; list.add(endpoint); save(); }
      return true;
    },
    remove(endpoint) { if (list.delete(endpoint)) save(); },
    // El aviso caduca cuando termina el evento, para no llegar tarde.
    async notify(end) {
      const ttl = Math.max(0, Math.min(Math.floor((end - Date.now()) / 1000), 28 * 86400));
      const all = [...list]; let failed = 0;
      for (let i = 0; i < all.length; i += 50) {
        const r = await Promise.allSettled(all.slice(i, i + 50).map(e => send(e, ttl)));
        failed += r.filter(x => x.status === 'rejected').length;
      }
      save();
      if (failed) console.log(`Avisos: ${failed} de ${all.length} no se pudieron enviar.`);
    },
  };
}
