import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../api/health.js';

function invoke(method) {
  const result = { headers: {} };
  const response = {
    setHeader(name, value) { result.headers[name] = value; },
    status(code) { result.code = code; return this; },
    json(body) { result.body = body; return this; },
    end() { result.ended = true; return this; },
  };
  handler({ method }, response);
  return result;
}

test('GET returns liveness without caching', () => {
  const result = invoke('GET');
  assert.equal(result.code, 200);
  assert.equal(result.body.status, 'ok');
  assert.equal(result.body.service, 'herehear');
  assert.ok(Number.isFinite(Date.parse(result.body.timestamp)));
  assert.equal(result.headers['Cache-Control'], 'no-store');
});
test('HEAD succeeds without a body', () => {
  const result = invoke('HEAD');
  assert.equal(result.code, 200);
  assert.equal(result.ended, true);
  assert.equal(result.body, undefined);
});
test('unsupported methods are rejected', () => {
  for (const method of ['POST', 'PUT', 'DELETE']) {
    const result = invoke(method);
    assert.equal(result.code, 405);
    assert.equal(result.headers.Allow, 'GET, HEAD');
  }
});
