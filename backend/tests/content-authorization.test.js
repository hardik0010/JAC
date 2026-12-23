const { test } = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../middleware/auth');

// Content mutations must authenticate before uploads, validation, or database writes.
for (const name of ['projects', 'services', 'gallery', 'team', 'admin']) {
  test(name + ' mutations require admin authorization', () => {
    const router = require('../routes/' + name);
    for (const { route } of router.stack) {
      if (!route || !['post', 'put', 'patch', 'delete'].some(method => route.methods[method])) continue;
      if (name === 'admin' && route.path === '/login' && route.methods.post) continue;
      assert.equal(route.stack[0].handle, auth, name + route.path);
    }
  });
}

test('a visitor without an admin session is denied before a write handler runs', async () => {
  const res = {
    status(code) { this.code = code; return this; },
    json() {}
  };
  await auth({ header: () => undefined }, res, () => assert.fail('Unexpected access'));
  assert.equal(res.code, 401);
});
