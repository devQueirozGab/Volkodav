import test from 'node:test';
import assert from 'node:assert/strict';
import { createPass, verifyPass } from '../server/access-gate.js';

test('access pass round-trip and tamper rejection', () => {
  const secret = 'test-secret-key';
  const pass = createPass(secret);
  assert.equal(verifyPass(pass, secret), true);
  assert.equal(verifyPass(pass, 'wrong-secret'), false);
  assert.equal(verifyPass(`${pass}x`, secret), false);
  assert.equal(verifyPass('0.invalid', secret), false);
  assert.equal(verifyPass('', secret), false);
});

test('access pass rejects malformed format', () => {
  assert.equal(verifyPass('not-a-valid-token', 'secret'), false);
  assert.equal(verifyPass('123.abc.def', 'secret'), false);
});
