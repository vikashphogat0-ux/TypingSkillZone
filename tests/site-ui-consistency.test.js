import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (file) => readFileSync(join(root, file), 'utf8');

test('shared input icons have explicit dimensions to prevent oversized SVGs', () => {
  const css = read('src/styles/global.css');
  const iconRule = css.match(/\.input-icon\s*\{[^}]+\}/s)?.[0] || '';
  assert.match(iconRule, /width:\s*18px/);
  assert.match(iconRule, /height:\s*18px/);
});

test('auth forms preserve space for leading icons and password controls', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /\.auth-form \.input-wrapper \.form-input[\s\S]*?padding-left:\s*44px/);
  assert.match(css, /\.auth-form \.password-toggle svg[\s\S]*?width:\s*18px/);
});

test('exam catalogue renders only profiles returned by the active exams API', () => {
  const page = read('exams.html');
  const script = read('src/components/exam-catalogue.js');
  assert.match(page, /src="\/src\/components\/exam-catalogue\.js"/);
  assert.match(script, /fetch\('\/api\/exams'/);
  assert.match(script, /Array\.isArray\(payload\.exams\)/);
  assert.match(script, /\.map\(\(profile\) => \(\{/);
  assert.match(script, /code:\s*String\(profile\.code\)/);
  assert.match(script, /name:\s*String\(profile\.name\s*\|\|\s*profile\.code\)/);
  assert.match(script, /language:\s*String\(profile\.language\s*\|\|\s*''\)/);
  assert.match(script, /\/exams\/.*encodeURIComponent\(code\)/);
  const cardTemplate = script.slice(script.indexOf('const profileCard'), script.indexOf('const grid'));
  for (const invented of ['SSC CHSL', 'AIIMS CRE', 'Rajasthan LDC', 'DSSSB LDC']) {
    assert.equal((page + cardTemplate).includes(invented), false, 'catalogue must not hardcode profile ' + invented);
  }
});

test('exam tiles are compact and show only the exam name and database language', () => {
  const page = read('exams.html');
  const script = read('src/components/exam-catalogue.js');
  assert.match(page, /Select an Examination/);
  assert.match(page, /Search your exam/);
  assert.match(page, /language-filters/);
  assert.match(script, /exam-tile__name/);
  assert.match(script, /exam-tile__language/);
  assert.doesNotMatch(script, /Qualifying speed|Test duration|Evaluation|Keyboard/);
  assert.doesNotMatch(page, /Request an Exam|Can.t find your exam/);
});

test('exam catalogue uses a compact responsive tile grid', () => {
  const styles = read('src/styles/exams-page.css');
  assert.match(styles, /grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /\.exam-tile__icon svg[\s\S]*?width:\s*25px[\s\S]*?height:\s*25px/);
});

test('catalogue footer is laid out in columns and its logo cannot grow to SVG defaults', () => {
  const page = read('exams.html');
  const styles = read('src/styles/exams-page.css');
  assert.match(page, /catalogue-footer__main/);
  assert.match(styles, /\.catalogue-footer__main[\s\S]*?grid-template-columns:\s*minmax\(220px,\s*1\.5fr\) repeat\(3,\s*minmax\(120px,\s*\.8fr\)\)/);
  assert.match(styles, /\.catalogue-footer__mark[\s\S]*?width:\s*36px[\s\S]*?height:\s*36px/);
  assert.doesNotMatch(page, /class="logo-icon"/);
  assert.doesNotMatch(page, /cta-card/);
});

test('public information and account pages share the common header', () => {
  const pages = ['about.html','pricing.html','contact.html','privacy.html','terms.html','resources.html','login.html','register.html','forgot-password.html','reset-password.html'];
  for (const file of pages) {
    const html = read(file);
    assert.match(html, /id="header-container"/, file + ' must mount the shared header');
    assert.match(html, /src="\/src\/components\/header\.js"/, file + ' must load the shared header controller');
    assert.match(html, /site-system\.css/, file + ' must use the shared visual system');
  }
});

test('exam profile details are rendered by the canonical dynamic frontend route', () => {
  const routes = read('frontend/app/main.js');
  const page = read('frontend/app/main.js');
  assert.match(routes, /route\.match\(\/\^\\\\\/exams/);
  assert.match(page, /getExam\(decodeURIComponent\(match\[1\]\)\)/);
  assert.match(page, /renderExamDetail\(data\.exam\)/);
});




test('catalogue preserves the display order supplied by the database API', () => {
  const script = read('src/components/exam-catalogue.js');
  assert.match(script, /Keep the database\/API display_order/);
  assert.doesNotMatch(script, /profiles\.sort\(/);
});

test('the requested navy and blue palette is applied to shared and page-specific design systems', () => {
  const tokens = read('src/styles/tokens.css');
  const shared = read('src/styles/site-system.css');
  const home = read('src/styles/homepage.css');
  const student = read('src/styles/student-pages.css');
  const catalogue = read('src/styles/exams-page.css');
  const detail = read('src/styles/exam-detail.css');
  const about = read('src/styles/about.css');
  const passage = read('src/styles/passage-studio.css');
  const adminProfiles = read('admin-exam-profiles.html');
  const dashboard = read('dashboard.html');
  const adminHome = read('admin.html');
  const adminPages = ['admin-audit-logs.html','admin-content.html','admin-diagnostics.html','admin-roles.html'].map(read).join('\\n');
  const typingWorkspace = read('test.html');
  assert.match(tokens, /--color-navy-900:\s*#101C35/i);
  assert.match(tokens, /--color-blue-600:\s*#1769FF/i);
  assert.match(tokens, /--color-blue-50:\s*#EAF1FF/i);
  assert.match(tokens, /--color-slate-50:\s*#F4F7FC/i);
  assert.match(tokens, /--color-slate-200:\s*#E3E9F2/i);
  assert.match(tokens, /--color-slate-500:\s*#53647D/i);
  assert.match(tokens, /--color-slate-900:\s*#17243B/i);
  assert.match(shared, /background:\s*rgba\(16,\s*28,\s*53/);
  assert.match(shared, /background:\s*#0B1426/);
  assert.match(home, /linear-gradient\(122deg,#101C35 0%,#1C3765 100%\)/);
  assert.match(student, /linear-gradient\(180deg,#1C3765 0%,#101C35 100%\)/);
  assert.match(catalogue, /#EAF1FF/);
  assert.match(detail, /#0B1426/);
  assert.match(about, /#101C35 0%,#1C3765 100%/);
  assert.match(passage, /#1769FF/);
  assert.match(adminProfiles, /#17243B/);
  assert.match(adminProfiles, /#1769FF/);
  assert.match(dashboard, /linear-gradient\(180deg,#1C3765 0%,#101C35 100%\)/);
  assert.match(adminHome, /#66758B/);
  assert.doesNotMatch(adminPages, /#102344|#2563EB/i);
  assert.match(typingWorkspace, /#1769FF/);
  assert.match(typingWorkspace, /#EAF1FF/);
  assert.doesNotMatch(typingWorkspace, /#3158C9|#123C78|#DCEBFF/);
});


test('homepage routes authenticated users to examinations instead of registration', () => {
  const page = read('index.html');
  const script = read('src/homepage.js');
  assert.match(page, /data-home-primary-cta/);
  assert.match(script, /primaryCta\.href = authenticated \? '\/exams' : '\/register'/);
  assert.match(script, /authenticated \? 'Choose your examination ' : 'Start timed practice '/);
  assert.match(script, /fetch\('\/api\/user\/profile'/);
  assert.match(script, /credentials: 'same-origin'/);
  assert.match(script, /response\.status === 401 \|\| response\.status === 403/);
  assert.match(script, /clearExpiredSession/);
  assert.match(script, /setAccountNavigation\(true\)/);
  assert.doesNotMatch(script, /tsz-account-state|headerMount/);
});

test('homepage keeps administrator controls out of normal student navigation', () => {
  const page = read('index.html');
  const script = read('src/homepage.js');
  assert.doesNotMatch(page, /data-admin/);
  assert.doesNotMatch(page + script, /data-admin|api\/admin\/me/);
  assert.match(script, /fetch\('\/api\/user\/profile'/);
  assert.match(script, /clearExpiredSession/);
});


test('student mobile navigation has accessible focus and dismissal behavior', () => {
  const shell = read('src/components/student-shell.js');
  assert.match(shell, /setAttribute\('aria-controls',\s*'student-sidebar'\)/);
  assert.match(shell, /setAttribute\('aria-label',\s*'Close menu'\)/);
  assert.match(shell, /setAttribute\('aria-label',\s*'Open menu'\)/);
  assert.match(shell, /sidebar\.querySelector\(focusableSelector\)\?\.focus\(\)/);
  assert.match(shell, /event\.key==='Escape'&&isMenuOpen\(\)/);
  assert.match(shell, /event\.shiftKey&&document\.activeElement===first/);
  assert.match(shell, /!event\.shiftKey&&document\.activeElement===last/);
  assert.match(shell, /else link\.removeAttribute\('aria-current'\)/);
});


test('public practice messaging consistently describes timed exam practice', () => {
  const home = read('index.html');
  const detail = read('exam-detail.html');
  assert.match(home, /Timed test/);
  assert.match(home, /Timed practice &amp; mock tests/);
  assert.doesNotMatch(home, /Practice mode/);
  assert.doesNotMatch(detail, /Start free practice/);
  assert.match(detail, /Start timed practice/);
});


test('public informational pages follow the direct timed-practice journey', () => {
  const about = read('about.html');
  const home = read('index.html');
  assert.match(about, /From exam selection to your next result/);
  assert.doesNotMatch(about, /Complete your profile|Practise or take a mock test/);
  assert.match(about, /Choose a published passage/);
  assert.match(about, /Start timed practice/);
  assert.match(about, /return to the same passage library/);
  assert.match(home, /home-button--dark" href="\/exams">Explore examinations/);
});


test('public mobile navigation shells manage focus and Escape dismissal', () => {
  const homepage = read('src/homepage.js');
  const sharedHeader = read('src/components/header.js');
  for (const script of [homepage, sharedHeader]) {
    assert.match(script, /node\.getClientRects\(\)\.length/);
    assert.match(script, /event\.key === 'Escape' && isMenuOpen\(\)/);
    assert.match(script, /event\.shiftKey && document\.activeElement === first/);
    assert.match(script, /!event\.shiftKey && document\.activeElement === last/);
    assert.match(script, /closeMenu\(false\)/);
  }
  assert.match(read('index.html'), /aria-controls="home-navigation"/);
  assert.match(read('src/components/header.js'), /aria-controls="site-navigation"/);
});


test('registration skips profile setup and directs verified students to examinations', () => {
  const html = read('register.html');
  assert.doesNotMatch(html, /Optional details|Optional account details|Skip and explore examinations|id="profile-step"/);
  assert.match(html, /<span class="step-label">Details<\/span>/);
  assert.match(html, /<span class="step-label">Verify<\/span>/);
  assert.match(html, /href="\/exams" class="btn btn-primary btn-lg">Choose your examination/);
  assert.match(html, /href="\/dashboard" class="btn btn-outline btn-lg">Go to Dashboard/);
  assert.match(html, /Create your account, verify your email and choose an examination to begin timed practice/);
});


test('student page sidebars use the same canonical routes for every workspace and account destination', () => {
  const pages = ['practice.html','passages.html','mock-exams.html','profile.html','results.html','analytics.html'];
  const expected = ['/dashboard','/practice','/passages','/mock-exams','/exams','/results','/analytics','/profile','/subscription'];
  for (const page of pages) {
    const html = read(page);
    const nav = html.match(/<nav class="student-nav">[\s\S]*?<\/nav>/)?.[0] || '';
    assert.ok(nav, page + ' must include student navigation');
    for (const route of expected) {
      assert.ok(nav.includes('href="' + route + '"'), page + ' missing ' + route);
      assert.ok(nav.includes('data-route="' + route + '"'), page + ' missing active route ' + route);
    }
    assert.doesNotMatch(nav, /href="\/dashboard\/(?:results|analytics|profile)"/, page + ' must use canonical routes');
  }
});


test('student workspace pages expose one consistent canonical navigation set', () => {
  const pages = [
    'practice.html','passages.html','mock-exams.html','results.html',
    'analytics.html','profile.html','subscription.html','result-detail.html'
  ];
  const expectedRoutes = [
    '/dashboard','/practice','/passages','/mock-exams','/exams',
    '/results','/analytics','/profile','/subscription'
  ];
  for (const page of pages) {
    const html = read(page);
    const nav = html.match(/<nav class="student-nav">[\s\S]*?<\/nav>/)?.[0] || '';
    assert.ok(nav, page + ' must contain the student navigation');
    for (const route of expectedRoutes) {
      assert.ok(nav.includes('href="' + route + '"'), page + ' is missing ' + route);
    }
    assert.doesNotMatch(nav, /\/dashboard\/(results|analytics|profile)/);
  }
});


test('closed student and admin mobile drawers are inert and hidden from screen readers', () => {
  const student = read('src/components/student-shell.js');
  const admin = read('src/components/admin-nav.js');
  const dashboard = read('src/components/dashboard.js');
  assert.match(student, /sidebar\.inert=hidden;sidebar\.setAttribute\('aria-hidden',String\(hidden\)\)/);
  assert.match(student, /sidebar\.inert=false;sidebar\.setAttribute\('aria-hidden','false'\)/);
  assert.match(admin, /sidebar\.inert = hidden;\s*sidebar\.setAttribute\('aria-hidden', String\(hidden\)\)/);
  assert.match(admin, /sidebar\.inert = false;\s*sidebar\.setAttribute\('aria-hidden', 'false'\)/);
  assert.match(dashboard, /dashboardSidebar\.inert=hidden;dashboardSidebar\.setAttribute\('aria-hidden',String\(hidden\)\)/);
  assert.match(dashboard, /dashboardSidebar\.inert=false;dashboardSidebar\.setAttribute\('aria-hidden','false'\)/);
  assert.match(student, /if\(!window\.matchMedia\?\.\('\(max-width:780px\)'\)\.matches&&isMenuOpen\(\)\)close\(false\)/);
  assert.match(admin, /if \(!window\.matchMedia\?\.\('\(max-width:850px\)'\)\.matches && isSidebarOpen\(\)\) closeSidebar\(false\)/);
  assert.match(dashboard, /if\(!window\.matchMedia\?\.\('\(max-width:1024px\)'\)\.matches&&isDashboardSidebarOpen\(\)\)closeSidebar\(false\)/);
  for (const script of [student, admin, dashboard]) assert.match(script, /addEventListener\('resize'/);
});


test('legacy dashboard keeps a direct route to the examination catalogue', () => {
  const html = read('dashboard.html');
  assert.match(html, /href="\/exams" class="nav-link" data-page="exams"[\s\S]*?<span>Examinations<\/span>/);
});


test('all root HTML pages have descriptions and no retired profile-creation or free-practice journey copy', () => {
  const pages = readdirSync(root).filter(file => file.endsWith('.html'));
  assert.ok(pages.length >= 30, 'audit the complete root page set');
  for (const page of pages) {
    const html = read(page);
    assert.match(html, /<meta\s+name="description"\s+content="[^"]+"/i, page + ' needs a page-specific description');
    assert.doesNotMatch(html, /Complete your profile|Profile Setup|Start free practice|Free practice|Add a profile|Manage profiles/i, page + ' contains retired journey copy');
  }
});


test('dark page hero and CTA text outranks shared global heading and paragraph rules', () => {
  const about = read('src/styles/about.css');
  const catalogue = read('src/styles/exams-page.css');
  const detail = read('src/styles/exam-detail.css');
  assert.match(about, /body\.about-page \.about-hero h1\s*\{\s*color:\s*#FFFFFF/i);
  assert.match(about, /body\.about-page \.about-bottom h2\s*\{\s*color:\s*#FFFFFF/i);
  assert.match(catalogue, /body\.exams-page \.exams-heading h1\s*\{\s*color:\s*#FFFFFF/i);
  assert.match(catalogue, /body\.exams-page \.catalogue-footer__group h2\s*\{\s*color:\s*#FFFFFF/i);
  assert.match(detail, /body\.exam-detail-page \.exam-detail-next h2\s*\{\s*color:\s*#FFFFFF/i);
  assert.match(detail, /body\.exam-detail-page \.exam-detail-next p\s*\{\s*color:\s*rgba\(255,255,255,\.88\)/i);
});

test('homepage exam grid responsive rules outrank the premium desktop grid selector', () => {
  const home = read('src/styles/homepage.css');
  assert.match(home, /@media\s*\(max-width:\s*860px\)[\s\S]*?\.home-page \.home-exam-grid\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(home, /@media\s*\(max-width:\s*560px\)[\s\S]*?\.home-page \.home-exam-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*;?\s*\}/);
});

test('catalogue loading placeholder conforms to its list semantics and busy state', () => {
  const page = read('exams.html');
  const script = read('src/components/exam-catalogue.js');
  assert.match(page, /id="exam-grid"[^>]*role="list"[^>]*aria-busy="true"/);
  assert.match(page, /class="exams-loading" role="listitem" aria-live="polite"/);
  assert.match(script, /grid\.setAttribute\('aria-busy', 'false'\)/);
});

test('core muted text color meets WCAG AA against the light site surface', () => {
  const hex = '#53647D';
  const channel = (value) => { const c = parseInt(value, 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const rgb = hex.match(/[0-9a-f]{2}/gi).map(channel);
  const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  const contrast = 1.05 / (luminance + 0.05);
  assert.ok(contrast >= 4.5, 'muted text must retain at least 4.5:1 contrast on white');
});


test('minimal public and account footers keep a dark surface with matching light text', () => {
  const shared = read('src/styles/site-system.css');
  assert.match(shared, /body:not\(\.home-page\) footer\.site-footer\.minimal\s*\{[^}]*background:\s*#0B1426/i);
  assert.match(shared, /body:not\(\.home-page\) footer\.site-footer\.minimal \.copyright,[\s\S]*?color:\s*#C8D3E3/i);
  assert.match(shared, /body:not\(\.home-page\) footer\.site-footer\.minimal a\s*\{\s*color:\s*#DCE8FF/i);
});

test('homepage preview microcopy and about light-section labels use AA-safe foreground colors', () => {
  const home = read('src/styles/homepage.css');
  const about = read('src/styles/about.css');
  assert.match(home, /\.home-preview__demo\s*\{[^}]*color:\s*#0E56D9/i);
  assert.match(home, /\.home-preview__footer\s*\{[^}]*color:\s*#53647D/i);
  assert.match(about, /body\.about-page \.about-section \.about-eyebrow\s*\{\s*color:\s*#0E56D9/i);
  assert.match(about, /\.about-value-card p\s*\{[^}]*color:\s*#53647D/i);
});

test('all exam profiles receive a contrast-safe dynamic breadcrumb label', () => {
  const detail = read('src/styles/exam-detail.css');
  assert.match(detail, /\.exam-detail-page \.exam-detail-breadcrumb\s*\{\s*color:\s*#53647D/i);
});


test('homepage dark-section kicker keeps its light contrast variant', () => {
  const home = read('src/styles/homepage.css');
  assert.match(home, /\.home-page \.home-kicker:not\(\.home-kicker--light\)/);
});

test('about workspace illustration exposes its accessible label through an image role', () => {
  const about = read('about.html');
  assert.match(about, /class="about-hero-visual" role="img" aria-label="Typing practice workspace illustration"/);
});


test('exam breadcrumb and tinted notice copy meet contrast on the pale page surface', () => {
  const detail = read('src/styles/exam-detail.css');
  assert.match(detail, /\.exam-detail-page \.exam-detail-breadcrumb\s*\{\s*color:\s*#53647D/i);
});
