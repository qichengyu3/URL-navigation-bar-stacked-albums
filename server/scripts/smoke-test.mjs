import { spawn } from 'child_process';
import crypto from 'crypto';
import http from 'http';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { prisma } from '../src/db.js';
import { hashPassword } from '../src/utils/password.js';
import { sanitizeExcelCell } from '../src/utils/excelExport.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(__dirname, '..');
const LOOPBACK = ['127', '0', '0', '1'].join('.');
const JWT_SECRET = 'smoke-test-ephemeral-jwt-secret-2026';
const SIGN_SECRET = process.env.API_SIGN_SECRET || 'local-dev-api-sign-secret-2026';

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, LOOPBACK, () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3299;
      srv.close(() => resolve(port));
    });
  });
}

function signHeaders(method, pathOnly) {
  const ts = Date.now().toString();
  const sign = crypto
    .createHmac('sha256', SIGN_SECRET)
    .update(`${ts}.${method}.${pathOnly}`)
    .digest('hex');
  return { 'X-Timestamp': ts, 'X-Sign': sign };
}

function httpReq(port, method, reqPath, { headers = {}, body = null, rawBody = null } = {}) {
  return new Promise((resolve, reject) => {
    const payload = rawBody !== null ? rawBody : body !== null ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload !== null && !reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    if (payload !== null && !reqHeaders['Content-Length']) {
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(
      { hostname: LOOPBACK, port, path: reqPath, method, headers: reqHeaders },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            // non-JSON response
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

async function waitForHealth(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await httpReq(port, 'GET', '/api/health');
      if (res.status === 200 && res.json?.status === 'ok') return res.json;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Server did not become healthy within 15s');
}

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function main() {
  const port = await getFreePort();
  const childEnv = { ...process.env };
  delete childEnv.HTTP_PROXY;
  delete childEnv.HTTPS_PROXY;
  delete childEnv.http_proxy;
  delete childEnv.https_proxy;

  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: SERVER_ROOT,
    env: {
      ...childEnv,
      PORT: String(port),
      HOST: LOOPBACK,
      JWT_SECRET,
      API_SIGN_SECRET: SIGN_SECRET,
      API_ENCRYPT_RESPONSE: '0'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let stderrTail = '';
  child.stderr.on('data', (d) => {
    stderrTail = (stderrTail + d.toString()).slice(-2000);
  });

  const tempUsername = `__smoke_admin_${Date.now()}__`;
  let tempUserId = null;
  const createdVisitIds = [];
  let prevPrivacySetting = null;
  let touchedPrivacySetting = false;

  const results = [];
  const step = async (name, fn) => {
    const t0 = performance.now();
    await fn();
    results.push({ name, ms: Math.round(performance.now() - t0) });
  };

  try {
    await step('1. Health check (/api/health)', async () => {
      const h = await waitForHealth(port);
      assert(h.status === 'ok' && h.db === 'ok', `Unexpected health: ${JSON.stringify(h)}`);
    });

    await step('2. Home bootstrap 200 & ETag 304', async () => {
      const unauth = await httpReq(port, 'GET', '/api/home/bootstrap');
      assert(unauth.status === 403, `Expected 403 unsigned, got ${unauth.status}`);

      const res = await httpReq(port, 'GET', '/api/home/bootstrap', {
        headers: signHeaders('GET', '/api/home/bootstrap')
      });
      assert(res.status === 200, `Bootstrap failed: ${res.status} ${res.text}`);
      const etag = res.headers['etag'];
      assert(Boolean(etag), 'Missing ETag header on /api/home/bootstrap');

      const data = res.json || {};
      for (const k of ['settings', 'categories', 'sites', 'popularSites', 'blogPosts', 'softwareMeta']) {
        assert(k in data, `Missing key "${k}" in bootstrap response`);
      }
      const leaked = ['cos.secretId', 'cos.secretKey', 'cos.bucket', 'cos.region', 'cos.cdnDomain'].filter(
        (k) => k in (data.settings || {})
      );
      assert(leaked.length === 0, `Sensitive settings leaked: ${leaked.join(',')}`);
      if (Array.isArray(data.sites) && data.sites.length > 0) {
        assert('sortOrder' in data.sites[0], 'Missing sortOrder in /api/home/bootstrap sites');
      }

      const res304 = await httpReq(port, 'GET', '/api/home/bootstrap', {
        headers: {
          ...signHeaders('GET', '/api/home/bootstrap'),
          'If-None-Match': etag
        }
      });
      assert(res304.status === 304, `Expected 304 with If-None-Match, got ${res304.status}`);
    });

    await step('3. Invalid categoryId validation (400)', async () => {
      const res = await httpReq(port, 'GET', '/api/sites?categoryId=invalid_abc', {
        headers: signHeaders('GET', '/api/sites')
      });
      assert(res.status === 400, `Expected 400 for invalid categoryId, got ${res.status}`);
    });

    await step('4. Auth tokenVersion revocation, change-password, AuditLog, SSRF/SVG/Stats & Privacy IP', async () => {
      const initialPass = 'SmokeInit#2026!';
      const nextPass = 'SmokeNext#2026!';
      const created = await prisma.user.create({
        data: {
          username: tempUsername,
          password: await hashPassword(initialPass),
          role: 'admin',
          tokenVersion: 0
        }
      });
      tempUserId = created.id;

      // Login -> tokenV0
      const loginRes = await httpReq(port, 'POST', '/api/auth/login', {
        body: { username: tempUsername, password: initialPass }
      });
      assert(loginRes.status === 200 && loginRes.json?.token, `Login failed: ${loginRes.status}`);
      const tokenV0 = loginRes.json.token;

      // Verify tokenV0 works on protected route
      const okBefore = await httpReq(port, 'GET', '/api/stats/audit-logs?pageSize=5', {
        headers: { Authorization: `Bearer ${tokenV0}` }
      });
      assert(okBefore.status === 200, `Expected 200 before password change, got ${okBefore.status}`);

      // Change password -> revokes tokenV0 and issues tokenV1
      const chgRes = await httpReq(port, 'POST', '/api/auth/change-password', {
        headers: { Authorization: `Bearer ${tokenV0}` },
        body: { oldPassword: initialPass, newPassword: nextPass }
      });
      assert(chgRes.status === 200 && chgRes.json?.token, `Change password failed: ${chgRes.status} ${chgRes.text}`);
      const tokenV1 = chgRes.json.token;
      assert(tokenV1 !== tokenV0, 'New token should differ from old token');

      // Old tokenV0 must immediately fail with 401 on protected routes,
      // be rejected by requireSignature (403 without X-Sign), and NEVER leak hidden data even with valid X-Sign
      const revokedRes = await httpReq(port, 'GET', '/api/stats/audit-logs?pageSize=5', {
        headers: { Authorization: `Bearer ${tokenV0}` }
      });
      assert(revokedRes.status === 401, `Expected 401 for revoked tokenV0, got ${revokedRes.status}`);

      const revokedNoSign = await httpReq(port, 'GET', '/api/sites?all=1', {
        headers: { Authorization: `Bearer ${tokenV0}` }
      });
      assert(revokedNoSign.status === 403, `Expected 403 for revoked token without X-Sign, got ${revokedNoSign.status}`);

      const activeDesktopCompat = await httpReq(port, 'GET', '/api/sites?all=1', {
        headers: { Authorization: `Bearer ${tokenV1}` }
      });
      assert(activeDesktopCompat.status === 200, `Expected 200 for active Bearer token (desktop compat), got ${activeDesktopCompat.status}`);

      const hiddenSite = await prisma.site.create({
        data: { title: `__smoke_hidden_${Date.now()}__`, url: `https://smoke-hidden-${Date.now()}.example.com`, hidden: true }
      });
      try {
        const revokedWithSign = await httpReq(port, 'GET', '/api/sites?all=1', {
          headers: { ...signHeaders('GET', '/api/sites'), Authorization: `Bearer ${tokenV0}` }
        });
        assert(revokedWithSign.status === 200, `Expected 200 anonymous view with valid X-Sign, got ${revokedWithSign.status}`);
        const leakedHidden = Array.isArray(revokedWithSign.json) && revokedWithSign.json.some((s) => s.id === hiddenSite.id);
        assert(!leakedHidden, 'Revoked token leaked hidden site via optionalAuth!');

        const revokedDetail = await httpReq(port, 'GET', `/api/sites/${hiddenSite.id}`, {
          headers: { ...signHeaders('GET', `/api/sites/${hiddenSite.id}`), Authorization: `Bearer ${tokenV0}` }
        });
        assert(revokedDetail.status === 404, `Expected 404 for hidden site with revoked token, got ${revokedDetail.status}`);
      } finally {
        await prisma.site.delete({ where: { id: hiddenSite.id } }).catch(() => {});
      }

      // Batch delete malformed IDs must return 400 (not 500)
      const badBatch = await httpReq(port, 'POST', '/api/sites/batch-delete', {
        headers: { Authorization: `Bearer ${tokenV1}` },
        body: { ids: ['abc', null] }
      });
      assert(badBatch.status === 400, `Expected 400 for malformed batch-delete ids, got ${badBatch.status}`);

      // Settings oversized value (>64KB) must return 400
      const oversizedSetting = await httpReq(port, 'POST', '/api/settings', {
        headers: { Authorization: `Bearer ${tokenV1}` },
        body: { key: 'smokeOversizedTest', value: 'x'.repeat(70 * 1024) }
      });
      assert(oversizedSetting.status === 400, `Expected 400 for oversized setting, got ${oversizedSetting.status}`);

      // New tokenV1 must succeed and see audit logs
      await new Promise((r) => setTimeout(r, 150));
      const auditRes = await httpReq(port, 'GET', '/api/stats/audit-logs?pageSize=10', {
        headers: { Authorization: `Bearer ${tokenV1}` }
      });
      assert(auditRes.status === 200, `Expected 200 with tokenV1, got ${auditRes.status}`);
      const actions = (auditRes.json?.items || []).map((i) => i.action);
      assert(actions.includes('auth.change_password'), `Expected auth.change_password in audit logs, got ${actions.join(',')}`);

      // Reuse tokenV1 for SSRF, SVG XSS, Excel formula & Stats granularity tests
      const authH = { Authorization: `Bearer ${tokenV1}` };

      // 6. SSRF / SVG XSS / Excel formula injection
      const ssrfTarget = `http://${LOOPBACK}:8080/favicon.ico`;
      const ssrfRes = await httpReq(port, 'GET', `/api/icons?url=${encodeURIComponent(ssrfTarget)}`, {
        headers: authH
      });
      assert(ssrfRes.status === 400, `Expected 400 for loopback SSRF URL, got ${ssrfRes.status}`);

      const boundary = '----SmokeSvgBoundary2026';
      const evilSvg = '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>';
      const multipartBody =
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="xss.svg"\r\n` +
        `Content-Type: image/svg+xml\r\n\r\n` +
        `${evilSvg}\r\n` +
        `--${boundary}--\r\n`;
      const svgRes = await httpReq(port, 'POST', '/api/upload', {
        headers: {
          ...authH,
          'Content-Type': `multipart/form-data; boundary=${boundary}`
        },
        rawBody: multipartBody
      });
      assert(svgRes.status === 400, `Expected 400 for malicious SVG upload, got ${svgRes.status}`);

      const escapedFormula = sanitizeExcelCell('=CMD|"/C calc"!A0');
      assert(escapedFormula === `'=CMD|"/C calc"!A0`, `Excel formula sanitization failed: ${escapedFormula}`);

      // 7. Stats day / week / month SQL pushdown
      for (const g of ['day', 'week', 'month']) {
        const sRes = await httpReq(
          port,
          'GET',
          `/api/stats/visits?start=2026-01-01&end=2026-12-29&granularity=${g}`,
          { headers: authH }
        );
        assert(sRes.status === 200, `Stats granularity=${g} failed: ${sRes.status}`);
        assert(sRes.json?.trend?.granularity === g, `Expected granularity=${g}, got ${sRes.json?.trend?.granularity}`);
        assert(Array.isArray(sRes.json?.trend?.buckets) && sRes.json.trend.buckets.length > 0, `Empty buckets for ${g}`);
      }

      // 8. Privacy IP masking mode ('masked')
      prevPrivacySetting = await prisma.setting.findUnique({ where: { key: 'privacyIpMode' } });
      touchedPrivacySetting = true;
      await httpReq(port, 'POST', '/api/settings', {
        headers: authH,
        body: { key: 'privacyIpMode', value: 'masked' }
      });
      const trackRes = await httpReq(port, 'POST', '/api/stats/track', {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) SmokeTest/1.0' },
        body: { path: '/__smoke_privacy_ip__' }
      });
      assert(trackRes.status === 200 && trackRes.json?.id, `Track failed: ${trackRes.text}`);
      createdVisitIds.push(trackRes.json.id);
      const visitRow = await prisma.visitLog.findUnique({ where: { id: trackRes.json.id } });
      assert(visitRow?.ip === '127.0.0.0', `Expected masked IP 127.0.0.0, got ${visitRow?.ip}`);
    });

    await step('5. 25-concurrency login brute-force protection (401<=10 & 429>=15)', async () => {
      const raceUser = `__smoke_race_${Date.now()}__`;
      const responses = await Promise.all(
        Array.from({ length: 25 }, () =>
          httpReq(port, 'POST', '/api/auth/login', {
            body: { username: raceUser, password: 'wrong-password-123' }
          })
        )
      );
      const count401 = responses.filter((r) => r.status === 401).length;
      const count429 = responses.filter((r) => r.status === 429).length;
      assert(
        count401 <= 10 && count429 >= 15 && count401 + count429 === 25,
        `Expected 401<=10 & 429>=15, got 401=${count401}, 429=${count429}`
      );
    });

    console.log(JSON.stringify({ ok: true, port, checks: results }, null, 2));
  } finally {
    if (!child.killed) {
      child.kill('SIGTERM');
      await new Promise((r) => {
        child.once('exit', r);
        setTimeout(() => {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
          r();
        }, 3000);
      });
    }

    if (touchedPrivacySetting) {
      if (prevPrivacySetting) {
        await prisma.setting
          .update({ where: { key: 'privacyIpMode' }, data: { value: prevPrivacySetting.value } })
          .catch(() => {});
      } else {
        await prisma.setting.delete({ where: { key: 'privacyIpMode' } }).catch(() => {});
      }
    }
    if (createdVisitIds.length > 0) {
      await prisma.visitLog.deleteMany({ where: { id: { in: createdVisitIds } } }).catch(() => {});
    }
    if (tempUserId !== null) {
      await prisma.auditLog.deleteMany({ where: { userId: tempUserId } }).catch(() => {});
      await prisma.user.delete({ where: { id: tempUserId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[smoke-test] FAILED:', err.message);
  process.exit(1);
});
