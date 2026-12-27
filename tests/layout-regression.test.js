import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (file) => readFileSync(join(process.cwd(), file), 'utf8');

test('all admin summary panels use a shared four-column desktop grid', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /\.admin-content \.admin-stats-grid,[\s\S]{0,180}display:\s*grid/);
  assert.match(css, /\.admin-content \.admin-stats-grid,[\s\S]{0,260}grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /\.admin-content \.admin-mini-stat\s*\{[^}]*min-width:\s*0/);
});

test('admin summary panels collapse to two columns and then one narrow column', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /@media\s*\(max-width:\s*980px\)[\s\S]*?\.admin-content \.admin-stats-grid,[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /@media\s*\(max-width:\s*360px\)[\s\S]*?\.admin-content \.admin-stats-grid,[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/);
});

test('admin toolbar controls wrap safely and become full width on mobile', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /\.admin-content \.toolbar-row\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(css, /\.admin-content \.toolbar-row > input\[type="search"\]\s*\{[^}]*width:\s*auto/);
  assert.match(css, /@media\s*\(max-width:\s*560px\)[\s\S]*?\.admin-content \.toolbar-row > select,[\s\S]*?width:\s*100%/);
});

test('admin tables remain readable through horizontal scrolling on narrow screens', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /\.admin-content \.table-wrapper\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(css, /\.admin-content \.table-wrapper table\s*\{[^}]*min-width:\s*760px/);
});

test('every admin landing page has the shared shell, guard and navigation controller', () => {
  const pages = [
    'admin.html', 'admin-students.html', 'admin-institutes.html',
    'admin-exams.html', 'admin-exam-profiles.html', 'admin-passages.html',
    'admin-roles.html', 'admin-content.html', 'admin-audit-logs.html'
  ];
  for (const file of pages) {
    const html = read(file);
    assert.match(html, /class="admin-layout"/, file);
    assert.match(html, /class="admin-content"/, file);
    assert.match(html, /site-system\.css/, file);
    assert.match(html, /admin-guard\.js/, file);
    assert.match(html, /admin-nav\.js/, file);
  }
});

test('all student workspace landing pages load the shared student shell and stylesheet', () => {
  const pages = [
    'analytics.html', 'mock-exams.html', 'passages.html', 'practice.html',
    'profile.html', 'results.html', 'subscription.html'
  ];
  for (const file of pages) {
    const html = read(file);
    assert.match(html, /class="student-layout"/, file);
    assert.match(html, /student-pages\.css/, file);
    assert.match(html, /student-shell\.js/, file);
  }
});

test('all static local page links resolve to a configured page or supported dynamic route', () => {
  const routes = read('src/index.js');
  const block = routes.match(/const pageAliases = \{([\s\S]*?)\n\};/);
  assert.ok(block, 'page alias table must exist');
  const aliases = new Set([...block[1].matchAll(/'([^']+)'\s*:/g)].map(match => match[1]));
  // Public shortcut routes may be implemented as explicit redirects rather than
  // static page aliases. Count only routes that have a real app.get redirect.
  const redirects = new Set(
    [...routes.matchAll(/app\.get\('([^']+)',\s*\(c\)\s*=>\s*c\.redirect\(/g)]
      .map(match => match[1])
  );
  const allowedDynamic = (route) =>
    /^\/admin\/content\/[^/]+$/.test(route) ||
    /^\/exams\/[^/]+$/.test(route) ||
    /^\/test\/[^/]+\/(next|[^/]+)$/.test(route);
  for (const file of readdirSync(process.cwd()).filter(name => name.endsWith('.html'))) {
    const html = read(file);
    for (const match of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
      const href = match[1];
      if (!href.startsWith('/') || href.startsWith('/#') ||
          /^\/[^?#]+\.(?:css|js|json|png|jpe?g|svg|webp|ico|woff2?)($|[?#])/i.test(href)) continue;
      const route = href.split(/[?#]/)[0].replace(/\/$/, '') || '/';
      if (route === '/' || route === '/about' || route === '/faq' || aliases.has(route) || redirects.has(route) || allowedDynamic(route)) continue;
      assert.fail(file + ' links to unconfigured local route ' + href);
    }
  }
});


test('admin desktop shell separates the sidebar and content into non-overlapping columns', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /\.admin-layout\s*\{[^}]*display:\s*grid/);
  assert.match(css, /\.admin-layout\s*\{[^}]*grid-template-columns:\s*272px\s+minmax\(0,\s*1fr\)/);
  assert.match(css, /\.admin-layout:has\(> \.admin-sidebar\.collapsed\)\s*\{[^}]*grid-template-columns:\s*76px\s+minmax\(0,\s*1fr\)/);
  assert.match(css, /\.admin-layout > \.admin-main\s*\{[^}]*grid-column:\s*2/);
  assert.match(css, /\.admin-layout > \.admin-sidebar\s*\{[^}]*grid-column:\s*1/);
});

test('admin mobile shell uses a full-width content view with a separate drawer overlay', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /@media\s*\(max-width:\s*850px\)[\s\S]*?\.admin-layout\s*\{[^}]*display:\s*block/);
  assert.match(css, /@media\s*\(max-width:\s*850px\)[\s\S]*?\.admin-layout > \.admin-sidebar\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /@media\s*\(max-width:\s*850px\)[\s\S]*?\.admin-layout > \.admin-main\s*\{[^}]*width:\s*100%/);
  assert.match(css, /\.admin-layout > \.admin-sidebar-overlay\.open\s*\{[^}]*pointer-events:\s*auto/);
});


test('admin mobile drawer exposes control state and traps focus until dismissed', () => {
  const html = read('admin.html');
  const script = read('src/components/admin-nav.js');
  assert.match(html, /id="admin-mobile-menu-btn"[^>]*aria-expanded="false"/);
  assert.match(script, /setAttribute\('aria-controls',\s*'admin-sidebar'\)/);
  assert.match(script, /setAttribute\('aria-label',\s*'Close menu'\)/);
  assert.match(script, /setAttribute\('aria-label',\s*'Open menu'\)/);
  assert.match(script, /sidebar\.querySelector\(focusableSelector\)\?\.focus\(\)/);
  assert.match(script, /event\.key === 'Escape' && isSidebarOpen\(\)/);
  assert.match(script, /event\.shiftKey && document\.activeElement === first/);
  assert.match(script, /!event\.shiftKey && document\.activeElement === last/);
  assert.match(script, /link\.addEventListener\('click', \(\) => closeSidebar\(false\)\)/);
});


test('legacy dashboard mobile drawer receives the same accessible focus behavior', () => {
  const html = read('dashboard.html');
  const script = read('src/components/dashboard.js');
  assert.match(html, /id="mobile-menu-btn"[^>]*aria-expanded="false"/);
  assert.match(script, /setAttribute\('aria-controls','sidebar'\)/);
  assert.match(script, /setAttribute\('aria-label','Close menu'\)/);
  assert.match(script, /setAttribute\('aria-label','Open menu'\)/);
  assert.match(script, /dashboardSidebar\.querySelector\(dashboardFocusable\)\?\.focus\(\)/);
  assert.match(script, /event\.key==='Escape'/);
  assert.match(script, /event\.shiftKey&&document\.activeElement===first/);
  assert.match(script, /!event\.shiftKey&&document\.activeElement===last/);
  assert.match(script, /querySelectorAll\('\.sidebar-nav a'\)\.forEach\(link=>link\.addEventListener\('click',\(\)=>closeSidebar\(false\)\)/);
});


test('student navigation highlights result history on result-detail and legacy alias routes', () => {
  const shell = read('src/components/student-shell.js');
  assert.match(shell, /path\.startsWith\('\/results\/'\)\?'\/results'/);
  assert.match(shell, /'\/dashboard\/results':'\/results'/);
  assert.match(shell, /'\/dashboard\/analytics':'\/analytics'/);
  assert.match(shell, /'\/dashboard\/profile':'\/profile'/);
  assert.match(shell, /const active=href===canonicalPath/);
});
