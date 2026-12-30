import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { studentShell } from '../frontend/app/student-shell.js';

test('every student workspace page has a direct public-home link and a sign-out control', () => {
  const html = studentShell('Results', '<p>Result history</p>');
  assert.match(html, /class="brand" href="\/rebuild"/);
  assert.match(html, /← Back to website/);
  assert.match(html, /data-student-logout/);
});

test('administrator public-website navigation resolves to root from both base and rebuild deployments', async () => {
  const root = await readFile(new URL('../frontend/app/admin.js', import.meta.url), 'utf8');
  assert.match(root, /ROOT\.slice\(0,-6\)\|\|"\/"/);
  assert.match(root, /← Public website/);
  assert.match(root, /href="\x27\+\(ROOT\.endsWith\("\/admin"\)/);
});

test('public navigation and footer provide consistent home links', async () => {
  const main = await readFile(new URL('../frontend/app/main.js', import.meta.url), 'utf8');
  assert.match(main, /aria-label="TypingSkillZone home"/);
  assert.match(main, /<a href="\$\{ROOT(?:\|\|['"]\/['"])?\}" \$\{active==="home"/);
  assert.match(main, /footer-brand[\s\S]*?href="\$\{ROOT(?:\|\|['"]\/['"])?\}"/);
});

test('student result history, analytics and detail reports use the shared home-enabled shell', async () => {
  const [results, student, testPage] = await Promise.all([
    readFile(new URL('../frontend/app/results.js', import.meta.url), 'utf8'),
    readFile(new URL('../frontend/app/student.js', import.meta.url), 'utf8'),
    readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8')
  ]);
  assert.match(results, /studentShell\(/);
  assert.match(student, /studentShell\(/);
  assert.match(testPage, /renderResultPage/);
});

test('student logout clears local session state and returns to login even if the API request fails', async () => {
  const shell = await readFile(new URL('../frontend/app/student-shell.js', import.meta.url), 'utf8');
  assert.match(shell, /Promise\.race\(\[api\("\/api\/auth\/logout",\{method:"POST",keepalive:true\}\),new Promise\(resolve=>window\.setTimeout\(resolve,1200\)\)\]\)/);
  assert.match(shell, /clearStudentSession\(\)/);
  assert.match(shell, /location\.assign\(ROOT\+"\/login"\)/);
  const admin = await readFile(new URL('../frontend/app/admin.js', import.meta.url), 'utf8');
  assert.match(admin, /Promise\.race\(\[api\('\/api\/auth\/logout',\{method:'POST',admin:true,keepalive:true\}\),new Promise\(resolve=>window\.setTimeout\(resolve,1200\)\)\]\)/);
  assert.match(admin, /clearAdminSession\(\)/);
});
