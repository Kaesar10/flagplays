// Prueba real: arranca server.mjs con el .env actual y pide POST /api/checkout.
// No cobra nada: solo crea la Checkout Session (no se paga).
import { spawn } from 'node:child_process';

const port = 5199;
const child = spawn('node', ['--env-file-if-exists=.env', 'server.mjs', String(port)], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PORT: String(port) },
});

let out = '';
child.stdout.on('data', (d) => { out += d; });
child.stderr.on('data', (d) => { out += d; });

await new Promise((res) => setTimeout(res, 1500));

try {
  const r = await fetch(`http://127.0.0.1:${port}/api/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ acepta: true }),
  });
  const text = await r.text();
  console.log('CHECKOUT_STATUS', r.status);
  console.log('CHECKOUT_BODY', text.slice(0, 600));
} catch (e) {
  console.log('CHECKOUT_ERROR', e.message);
}

console.log('--- SERVER LOG ---');
console.log(out.slice(0, 1000));
child.kill();
