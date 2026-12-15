import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { after, before, test } from 'node:test';

const PORT = 3987;
const BASE = `http://127.0.0.1:${PORT}`;
let server: ChildProcess;
let output = '';

// Por defecto se prueba con los datos en memoria; TEST_DB_PORT apunta a un MySQL desechable.
before(async () => {
  server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(PORT),
      HOST: '127.0.0.1',
      DB_PORT: process.env.TEST_DB_PORT || '1',
      EMAIL_USER: '',
      EMAIL_PASS: '',
    },
  });
  server.stdout!.on('data', d => (output += d));
  server.stderr!.on('data', d => (output += d));
  for (let i = 0; i < 100 && !output.includes('Servidor en'); i++) await new Promise(r => setTimeout(r, 100));
  assert.match(output, /Servidor en/, output);
});

after(() => {
  server.kill();
});

async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as any };
}

async function login(username: string, password = '123'): Promise<string> {
  const { status, data } = await call('POST', '/api/login', { username, password });
  assert.equal(status, 200, JSON.stringify(data));
  return data.token;
}

const codeFor = (email: string) => {
  const codes = [...output.matchAll(new RegExp(`para ${email}: (\\d{6})`, 'g'))];
  return codes.at(-1)?.[1];
};

test('la API exige una sesión válida', async () => {
  for (const path of ['/api/users', '/api/pets', '/api/adoptions', '/api/stats']) {
    assert.equal((await call('GET', path)).status, 401, path);
  }
  assert.equal((await call('GET', '/api/users', undefined, 'falso.token')).status, 401);
  assert.equal((await call('POST', '/api/login', { username: 'admin', password: 'mala' })).status, 401);
});

test('las respuestas nunca incluyen contraseñas ni códigos', async () => {
  const { data } = await call('GET', '/api/users', undefined, await login('admin'));
  assert.ok(data.length >= 4);
  for (const user of data) {
    for (const key of Object.keys(user)) assert.doesNotMatch(key, /password|code/);
  }
});

test('cada rol solo accede a lo que le corresponde', async () => {
  const adopter = await login('adopt');
  const volunteer = await login('vol');
  assert.equal((await call('GET', '/api/users', undefined, adopter)).status, 403);
  assert.equal((await call('PUT', '/api/users/4/role', { role: 'Administrador' }, adopter)).status, 403);
  assert.equal((await call('PUT', '/api/users/1', { full_name: 'x', email: 'x@x.com' }, volunteer)).status, 403);
  assert.equal((await call('PUT', '/api/adoptions/1/status', { status: 'Aprobado' }, volunteer)).status, 403);
});

test('registro, verificación y recuperación de contraseña', async () => {
  const email = `ana${Date.now()}@example.com`;
  const username = email.split('@')[0];
  const first = { full_name: 'Ana', email, username, password: 'primera-clave' };
  assert.equal((await call('POST', '/api/register', first)).status, 200);
  assert.equal((await call('POST', '/api/register', first)).status, 400);
  assert.equal((await call('POST', '/api/login', { username, password: first.password })).status, 403);
  assert.equal((await call('POST', '/api/verify-email', { email, code: codeFor(email) })).status, 200);
  await login(username, first.password);

  assert.equal((await call('POST', '/api/forgot-password', { email })).status, 200);
  await new Promise(r => setTimeout(r, 100));
  const code = codeFor(email);
  assert.equal((await call('POST', '/api/reset-password', { email, code: 'mal', password: 'segunda-clave' })).status, 400);
  assert.equal((await call('POST', '/api/reset-password', { email, code, password: 'segunda-clave' })).status, 200);
  assert.equal((await call('POST', '/api/reset-password', { email, code, password: 'otra-clave-mas' })).status, 400);
  assert.equal((await call('POST', '/api/login', { username, password: first.password })).status, 401);
  await login(username, 'segunda-clave');
});

test('crear y desactivar usuarios; desactivar corta la sesión', async () => {
  const admin = await login('admin');
  const created = await call('POST', '/api/users', { full_name: 'José Pérez', email: 'jose@example.com', role: 'Voluntario' }, admin);
  assert.equal(created.status, 201);
  assert.match(created.data.username, /^jose_perez/);
  const token = await login(created.data.username, created.data.temporaryPassword);
  const path = `/api/users/${created.data.id}`;
  assert.equal((await call('PUT', `${path}/status`, { active: false }, admin)).status, 200);
  assert.equal((await call('GET', '/api/pets', undefined, token)).status, 401);
  assert.equal((await call('DELETE', path, undefined, admin)).status, 200);
  assert.equal((await call('DELETE', '/api/users/1', undefined, admin)).status, 400);
});

test('una mascota solo admite una solicitud activa', async () => {
  const adopter = await login('adopt');
  const admin = await login('admin');
  const pets = (await call('GET', '/api/pets', undefined, adopter)).data;
  const pet = pets.find((p: any) => p.status === 'Disponible');
  assert.equal((await call('POST', '/api/adoptions', { pet_id: pet.id }, adopter)).status, 200);
  assert.equal((await call('POST', '/api/adoptions', { pet_id: pet.id }, adopter)).status, 409);

  const own = (await call('GET', '/api/adoptions', undefined, adopter)).data;
  assert.ok(own.every((a: any) => a.user_id === 4));
  const request = own.find((a: any) => a.pet_id === pet.id && a.status === 'Pendiente');
  assert.equal((await call('PUT', `/api/adoptions/${request.id}/status`, { status: 'Rechazado' }, admin)).status, 200);
  const updated = (await call('GET', '/api/pets', undefined, adopter)).data.find((p: any) => p.id === pet.id);
  assert.equal(updated.status, 'Disponible');
});

test('bloquea el acceso tras varios intentos fallidos', async () => {
  for (let i = 0; i < 5; i++) await call('POST', '/api/login', { username: 'nadie', password: 'x' });
  assert.equal((await call('POST', '/api/login', { username: 'nadie', password: 'x' })).status, 429);
});
