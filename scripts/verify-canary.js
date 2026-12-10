import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import handler from '../api/health.js';
import { isCanaryEnabled } from '../src/lib/canary.js';
import { probeHealth, runCanary } from './lib/canary-controller.js';

// Real HTTP checks against isolated local fixtures; no production fault injection.
mkdirSync('test-results', { recursive: true });
const fixtureRoot = mkdtempSync(join('test-results', 'canary-'));
const baseline = { schemaVersion: 1, releaseId: 'discovery-guide-v1', feature: 'discoveryGuide', percentage: 0 };

async function scenario(failAt) {
  const configPath = join(fixtureRoot, failAt ? 'rollback.json' : 'success.json');
  const writeConfig = async (config) => {
    writeFileSync(`${configPath}.tmp`, JSON.stringify(config));
    renameSync(`${configPath}.tmp`, configPath);
  };
  const readConfig = async () => JSON.parse(readFileSync(configPath, 'utf8'));
  await writeConfig(baseline);
  const observations = [];
  const server = createServer((request, response) => {
    const config = JSON.parse(readFileSync(configPath, 'utf8'));
    response.setHeader('Cache-Control', 'no-store');
    if (request.url === '/release-config.json') {
      response.setHeader('Content-Type', 'application/json');
      return response.end(JSON.stringify(config));
    }
    if (request.url !== '/api/health') { response.statusCode = 404; return response.end(); }
    if (failAt && config.percentage >= failAt) {
      response.writeHead(503, { 'Content-Type': 'application/json' });
      return response.end(JSON.stringify({ status: 'error', service: 'herehear', fault: 'isolated test fixture' }));
    }
    response.status = (code) => { response.statusCode = code; return response; };
    response.json = (body) => { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify(body)); };
    handler(request, response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const result = await runCanary({ readConfig, writeConfig, checkHealth: async () => {
      const response = await fetch(`${baseUrl}/release-config.json`, { signal: AbortSignal.timeout(3000) });
      assert.equal(response.status, 200);
      const config = await response.json();
      assert.deepEqual(config, await readConfig());
      const eligibleVisitors = Array.from({ length: 10000 }, (_, i) => `canary-synthetic-${i}`)
        .filter((id) => isCanaryEnabled(id, config)).length;
      observations.push({ percentage: config.percentage, eligibleVisitors });
      return probeHealth(`${baseUrl}/api/health`);
    } });
    const finalConfig = await readConfig();
    assert.equal(result.outcome, failAt ? 'rolled_back' : 'completed', JSON.stringify(result));
    assert.equal(finalConfig.percentage, failAt ? 0 : 100);
    assert.deepEqual(result.events.filter(({ type }) => type === 'stage_applied').map(({ percentage }) => percentage),
      failAt ? [1, 10, 50] : [1, 10, 50, 100]);
    if (failAt) assert.ok(result.events.some(({ health }) => health?.status === 503));
    return { scenario: failAt ? 'HTTP 503 at 50%; automatic rollback to 0%' : 'healthy rollout 1-10-50-100%',
      ...result, observations, finalConfig };
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

const report = {
  source: 'isolated HTTP integration scenarios with synthetic cohorts; not production traffic',
  generatedAt: new Date().toISOString(),
  healthy: await scenario(null),
  unhealthy: await scenario(50),
};
mkdirSync('docs/evidence', { recursive: true });
writeFileSync('docs/evidence/week11-canary-log.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ healthy: report.healthy.outcome, unhealthy: report.unhealthy.outcome,
  evidence: 'docs/evidence/week11-canary-log.json' }, null, 2));
