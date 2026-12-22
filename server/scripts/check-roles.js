import 'dotenv/config';

const B = process.argv[2] || 'http://localhost:3000';
const call = async (path, { method = 'GET', token, body } = {}) => {
  const res = await fetch(B + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

let failed = 0;
const check = (name, got, want) => {
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${got}, want ${want}`);
};

const email = `fan${Date.now()}@test.com`;
const creds = { email, password: 'password123', name: 'Fan Test' };

const signup = await call('/api/auth/signup', { method: 'POST', body: { ...creds, role: 'admin' } }); // tries to self-promote
check('signup', signup.status, 201);
check('signup ignores a role sent by the client', signup.data.user?.role, 'fan');
check('duplicate email', (await call('/api/auth/signup', { method: 'POST', body: creds })).status, 409);
check('wrong password', (await call('/api/auth/login', { method: 'POST', body: { email, password: 'nope-nope' } })).status, 401);
check('fan login', (await call('/api/auth/login', { method: 'POST', body: { email, password: creds.password } })).status, 200);

const admin = await call('/api/auth/login', { method: 'POST', body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD } });
check('admin login', admin.status, 200);
check('admin role', admin.data.user?.role, 'admin');

const sim = (token) => call('/api/matches/demo/simulate', { method: 'POST', token, body: { action: 'start' } });
check('simulate without token', (await sim()).status, 401);
check('simulate as fan', (await sim(signup.data.token)).status, 403);
check('simulate with a fake token', (await sim('abc.def.ghi')).status, 401);
check('simulate as admin', (await sim(admin.data.token)).status, 200);

console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);