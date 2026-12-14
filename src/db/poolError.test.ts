import test from 'node:test';
import assert from 'node:assert/strict';
import { isExpectedIdlePoolError } from './poolError.ts';

test('isExpectedIdlePoolError recognizes serverless/pooler idle connection termination', () => {
  assert.equal(isExpectedIdlePoolError(new Error('Connection terminated unexpectedly')), true);
  assert.equal(
    isExpectedIdlePoolError(Object.assign(new Error('reset'), { code: 'ECONNRESET' })),
    true
  );
  assert.equal(
    isExpectedIdlePoolError(Object.assign(new Error('admin shutdown'), { code: '57P01' })),
    true
  );
});

test('isExpectedIdlePoolError returns false for genuine unexpected SQL errors', () => {
  assert.equal(isExpectedIdlePoolError(new Error('password authentication failed')), false);
  assert.equal(
    isExpectedIdlePoolError(Object.assign(new Error('syntax error'), { code: '42601' })),
    false
  );
  assert.equal(isExpectedIdlePoolError(null), false);
});
