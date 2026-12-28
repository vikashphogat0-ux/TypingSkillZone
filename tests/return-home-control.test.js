import test from 'node:test';
import assert from 'node:assert/strict';
import { injectReturnHomeControl } from '../src/index.js';

test('adds one accessible return-home loader to every non-home HTML page', () => {
  const html = '<!doctype html><html><body><main>Page</main></body></html>';
  const result = injectReturnHomeControl(html, '/results');
  assert.match(result, /src="\/src\/components\/return-home\.js"/);
  assert.ok(result.indexOf('return-home.js') < result.indexOf('</body>'));
  assert.equal((injectReturnHomeControl(result, '/results').match(/return-home\.js/g) || []).length, 1);
});

test('does not add a redundant return-home control to the home page', () => {
  const html = '<html><body>Home</body></html>';
  assert.equal(injectReturnHomeControl(html, '/'), html);
  assert.equal(injectReturnHomeControl(html, '/index.html'), html);
});

test('supports HTML documents without a closing body tag', () => {
  assert.match(injectReturnHomeControl('<main>Page</main>', '/profile'), /return-home\.js/);
});
