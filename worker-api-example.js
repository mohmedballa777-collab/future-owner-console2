const CONNECTOR_JS = [
  "(function () {",
  "  var s = document.currentScript;",
  "  if (!s) return;",
  "  var appId = s.getAttribute('data-app') || 'all';",
  "  var apiBase = new URL(s.src).origin;",
  "  var overlayId = 'future-maintenance-overlay';",
  "  var barId = 'future-broadcast-bar';",
  "  var reloadKey = 'future_last_reload_' + appId;",
  "  function esc(t) {",
  "    return String(t || '').replace(/[&<>\"']/g, function (m) {",
  "      return ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'})[m];",
  "    });",
  "  }",
  "  function setMaintenance(paused, name) {",
  "    var old = document.getElementById(overlayId);",
  "    if (!paused) { if (old) old.remove(); return; }",
  "    if (old) return;",
  "    var ov = document.createElement('div');",
  "    ov.id = overlayId;",
  "    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#f0f2f5;color:#050505;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:Segoe UI,Tahoma,Arial,sans-serif;direction:rtl;';",
  "    ov.innerHTML = '<div style=\"background:#fff;border:1px solid rgba(24,119,242,0.2);border-radius:20px;padding:28px 22px;max-width:360px;width:100%;box-shadow:0 12px 30px rgba(0,0,0,0.08);\"><div style=\"font-size:38px;margin-bottom:10px;\">🛠️</div><h2 style=\"margin:0 0 8px;color:#1877f2;font-size:19px;\">التطبيق قيد الصيانة</h2><p style=\"margin:0;color:#5a6577;font-size:13px;line-height:1.7;\">تم إيقاف <strong>' + esc(name || 'التطبيق') + '</strong> مؤقتاً من لوحة المالك المركزية لمنظومة المستقبل.</p></div>';",
  "    document.body.appendChild(ov);",
  "  }",
  "  function showBroadcast(item) {",
  "    var old = document.getElementById(barId);",
  "    if (old) old.remove();",
  "    if (!item) return;",
  "    var dismissed = [];",
  "    try { dismissed = JSON.parse(localStorage.getItem('future_dismissed_msgs') || '[]'); } catch (e) {}",
  "    if (dismissed.indexOf(item.id) !== -1) return;",
  "    var bg = item.priority === 'urgent' ? '#e41e3f' : item.priority === 'important' ? '#d97706' : '#1877f2';",
  "    var bar = document.createElement('div');",
  "    bar.id = barId;",
  "    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483646;background:' + bg + ';color:#fff;padding:10px 14px;font-family:Segoe UI,Tahoma,Arial,sans-serif;direction:rtl;display:flex;align-items:center;justify-content:space-between;gap:10px;box-shadow:0 4px 14px rgba(0,0,0,0.2);font-size:13px;';",
  "    bar.innerHTML = '<div><strong>🔔 ' + esc(item.title) + ':</strong> ' + esc(item.body) + '</div><button id=\"future-msg-close\" style=\"background:rgba(255,255,255,0.22);border:none;color:#fff;border-radius:8px;padding:4px 10px;cursor:pointer;font-weight:bold;\">إغلاق</button>';",
  "    document.body.prepend(bar);",
  "    var btn = document.getElementById('future-msg-close');",
  "    if (btn) btn.onclick = function () {",
  "      bar.remove();",
  "      dismissed.push(item.id);",
  "      try { localStorage.setItem('future_dismissed_msgs', JSON.stringify(dismissed.slice(-50))); } catch (e) {}",
  "    };",
  "  }",
  "  function handleForceReload(reloadAt) {",
  "    if (!reloadAt) return;",
  "    var last = '';",
  "    try { last = localStorage.getItem(reloadKey) || ''; } catch (e) {}",
  "    if (last === reloadAt) return;",
  "    try { localStorage.setItem(reloadKey, reloadAt); } catch (e) {}",
  "    if (last || Date.now() - Date.parse(reloadAt) < 120000) {",
  "      window.location.reload();",
  "    }",
  "  }",
  "  function sync() {",
  "    fetch(apiBase + '/api/app-sync?app=' + encodeURIComponent(appId))",
  "      .then(function (r) { return r.ok ? r.json() : null; })",
  "      .then(function (data) {",
  "        if (!data || !data.ok) return;",
  "        handleForceReload(data.reloadAt);",
  "        setMaintenance(data.status === 'paused', data.appName);",
  "        if (data.status !== 'paused') showBroadcast(data.broadcasts && data.broadcasts[0]);",
  "      }).catch(function () {});",
  "  }",
  "  function ping() {",
  "    fetch(apiBase + '/api/heartbeat?app=' + encodeURIComponent(appId), { method: 'POST' }).catch(function () {});",
  "  }",
  "  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { sync(); ping(); });",
  "  else { sync(); ping(); }",
  "  setInterval(sync, 45000);",
  "  setInterval(ping, 300000);",
  "})();"
].join("\n");

async function ensureSignalsTable(env) {
  await env.DB.prepare(
    'CREATE TABLE IF NOT EXISTS app_signals (app_id TEXT PRIMARY KEY, last_seen TEXT, reload_at TEXT)'
  ).run();
}

async function ensureAutomationTables(env) {
  await env.DB.batch([
    env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS workflows (id TEXT PRIMARY KEY, name TEXT NOT NULL, trigger_type TEXT NOT NULL, trigger_key TEXT, steps_json TEXT NOT NULL, enabled INTEGER DEFAULT 1, created_at TEXT)'
    ),
    env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS workflow_runs (id TEXT PRIMARY KEY, workflow_id TEXT NOT NULL, status TEXT NOT NULL, summary TEXT, duration_ms INTEGER, created_at TEXT)'
    )
  ]);
}

function isAllowedWebhookUrl(rawUrl, env) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const list = (env.ALLOWED_WEBHOOK_HOSTS || '').trim();
    if (!list) return true;
    const allowed = list.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    return allowed.includes(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function runWorkflow(env, wf, payload = {}) {
  const started = Date.now();
  let steps = [];
  try { steps = JSON.parse(wf.steps_json || '[]'); } catch { steps = []; }
  const results = [];
  let failed = 0;

  for (const step of steps) {
    try {
      if (step.type === 'broadcast') {
        const targetsStr = step.targets === 'all' || !step.targets ? 'all' : JSON.stringify(step.targets);
        await env.DB.prepare(
          'INSERT INTO broadcasts (id, title, body, targets, priority, author) VALUES (?, ?, ?, ?, ?, ?)'
        ).bind(
          'b-wf-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
          String(step.title || wf.name),
          String(step.body || payload.message || 'تم تنفيذ سير عمل تلقائي.'),
          targetsStr,
          step.priority || 'normal',
          'مهندس الأتمتة'
        ).run();
        results.push({ type: 'broadcast', ok: true });
      } else if (step.type === 'toggle_app' && step.appId) {
        const nextStatus = step.status === 'paused' ? 'paused' : 'active';
        await env.DB.prepare('UPDATE apps SET status = ? WHERE id = ?').bind(nextStatus, step.appId).run();
        results.push({ type: 'toggle_app', appId: step.appId, status: nextStatus, ok: true });
      } else if (step.type === 'force_reload') {
        const target = step.appId || 'all';
        await ensureSignalsTable(env);
        await env.DB.prepare(
          'INSERT INTO app_signals (app_id, reload_at) VALUES (?, ?) ON CONFLICT(app_id) DO UPDATE SET reload_at = excluded.reload_at'
        ).bind(target, new Date().toISOString()).run();
        results.push({ type: 'force_reload', appId: target, ok: true });
      } else if (step.type === 'webhook' && step.url) {
        if (!isAllowedWebhookUrl(step.url, env)) {
          throw new Error('رابط Webhook غير مسموح (يجب HTTPS وأن يكون ضمن النطاقات المعتمدة)');
        }
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        try {
          const res = await fetch(step.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Future-Workflow': wf.id },
            body: JSON.stringify({ workflow: wf.name, trigger: wf.trigger_type, payload, timestamp: new Date().toISOString() }),
            signal: ctrl.signal
          });
          results.push({ type: 'webhook', status: res.status, ok: res.ok });
          if (!res.ok) failed++;
        } finally {
          clearTimeout(timer);
        }
      } else {
        results.push({ type: step.type || 'unknown', ok: false, error: 'نوع خطوة غير مدعوم' });
        failed++;
      }
    } catch (err) {
      failed++;
      results.push({ type: step.type || 'unknown', ok: false, error: err.message });
    }
  }

  const durationMs = Date.now() - started;
  const status = failed === 0 ? 'success' : failed < results.length ? 'partial' : 'failed';
  const runId = 'run-' + Date.now();

  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO workflow_runs (id, workflow_id, status, summary, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(runId, wf.id, status, JSON.stringify(results), durationMs, new Date().toISOString()),
    env.DB.prepare(
      'INSERT INTO audit_logs (id, actor, action, target, type) VALUES (?, ?, ?, ?, ?)'
    ).bind('log-' + Date.now(), 'مهندس الأتمتة', `تشغيل ${wf.name} (${status})`, wf.id, failed ? 'warn' : 'info')
  ]);

  return { runId, workflowId: wf.id, status, durationMs, results };
}

function checkOwnerAuth(request, env, cors) {
  if (!env.OWNER_TOKEN) return null;
  const authHeader = request.headers.get('Authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || (request.headers.get('X-Owner-Token') || '').trim();
  if (token !== env.OWNER_TOKEN) {
    return Response.json(
      { ok: false, error: 'غير مصرح: رمز المالك OWNER_TOKEN مفقود أو غير صحيح.' },
      { status: 401, headers: cors }
    );
  }
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Owner-Token, X-Webhook-Secret'
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    try {
      // === 1) مسارات عامة للتطبيقات المتصلة ===
      if (url.pathname === '/future-connect.js' && request.method === 'GET') {
        return new Response(CONNECTOR_JS, {
          headers: { ...cors, 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
        });
      }

      if (url.pathname === '/api/app-sync' && request.method === 'GET') {
        await ensureSignalsTable(env);
        const appId = url.searchParams.get('app') || 'all';
        const [appRow, sigRow, globalSig, bcastRes] = await Promise.all([
          env.DB.prepare('SELECT id, name, status, version FROM apps WHERE id = ?').bind(appId).first(),
          env.DB.prepare('SELECT reload_at FROM app_signals WHERE app_id = ?').bind(appId).first(),
          env.DB.prepare('SELECT reload_at FROM app_signals WHERE app_id = ?').bind('all').first(),
          env.DB.prepare('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT 20').all()
        ]);
        const rows = bcastRes.results || [];
        const broadcasts = rows.filter(r => {
          if (r.targets === 'all') return true;
          try { return JSON.parse(r.targets || '[]').includes(appId); } catch { return false; }
        });
        const aTime = sigRow?.reload_at || '';
        const gTime = globalSig?.reload_at || '';
        const reloadAt = aTime > gTime ? aTime : gTime;
        return Response.json({
          ok: true,
          appId,
          appName: appRow ? appRow.name : appId,
          status: appRow ? appRow.status : 'active',
          version: appRow ? appRow.version : 'v1.0',
          reloadAt: reloadAt || null,
          broadcasts
        }, { headers: cors });
      }

      if (url.pathname === '/api/heartbeat' && request.method === 'POST') {
        await ensureSignalsTable(env);
        const appId = url.searchParams.get('app');
        if (appId) {
          const now = new Date().toISOString();
          await env.DB.batch([
            env.DB.prepare('UPDATE apps SET opsToday = COALESCE(opsToday, 0) + 1 WHERE id = ?').bind(appId),
            env.DB.prepare(
              'INSERT INTO app_signals (app_id, last_seen) VALUES (?, ?) ON CONFLICT(app_id) DO UPDATE SET last_seen = excluded.last_seen'
            ).bind(appId, now)
          ]);
        }
        return Response.json({ ok: true }, { headers: cors });
      }

      if (url.pathname === '/api/notifications' && request.method === 'GET') {
        const appId = url.searchParams.get('app') || 'all';
        const rows = (await env.DB.prepare('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT 20').all()).results || [];
        const items = rows.filter(r => {
          if (r.targets === 'all') return true;
          try { return JSON.parse(r.targets || '[]').includes(appId); } catch { return false; }
        });
        return Response.json({ items }, { headers: cors });
      }

      // === 2) مستقبل Webhooks الخارجية (محمي بـ WEBHOOK_SECRET أو OWNER_TOKEN) ===
      if (url.pathname.startsWith('/api/hooks/') && request.method === 'POST') {
        await ensureAutomationTables(env);
        const hookKey = decodeURIComponent(url.pathname.replace('/api/hooks/', '').trim());
        const expectedSecret = env.WEBHOOK_SECRET || env.OWNER_TOKEN || '';
        if (expectedSecret) {
          const provided =
            request.headers.get('X-Webhook-Secret') ||
            (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim() ||
            url.searchParams.get('key') || '';
          if (provided !== expectedSecret) {
            return Response.json({ ok: false, error: 'مفتاح الـ Webhook غير صحيح.' }, { status: 401, headers: cors });
          }
        }
        const payload = await request.json().catch(() => ({}));
        const rows = (await env.DB.prepare(
          "SELECT * FROM workflows WHERE enabled = 1 AND trigger_type = 'webhook' AND trigger_key = ?"
        ).bind(hookKey).all()).results || [];

        if (!rows.length) {
          return Response.json({ ok: false, error: 'لا يوجد سير عمل مفعّل مرتبط بهذا الـ Webhook.' }, { status: 404, headers: cors });
        }
        const runs = await Promise.all(rows.map(wf => runWorkflow(env, wf, payload)));
        return Response.json({ ok: true, triggered: runs.length, runs }, { headers: cors });
      }

      // === 3) حماية مسارات المالك بـ OWNER_TOKEN ===
      const authError = checkOwnerAuth(request, env, cors);
      if (authError) return authError;

      // === 4) مسارات مهندس الأتمتة (Micro-workflows) ===
      if (url.pathname === '/api/workflows' && request.method === 'GET') {
        await ensureAutomationTables(env);
        const [wfRes, runsRes] = await Promise.all([
          env.DB.prepare('SELECT * FROM workflows ORDER BY created_at DESC').all(),
          env.DB.prepare('SELECT * FROM workflow_runs ORDER BY created_at DESC LIMIT 20').all()
        ]);
        return Response.json({
          ok: true,
          workflows: (wfRes.results || []).map(w => ({ ...w, steps: JSON.parse(w.steps_json || '[]'), enabled: Boolean(w.enabled) })),
          runs: runsRes.results || []
        }, { headers: cors });
      }

      if (url.pathname === '/api/workflows' && request.method === 'POST') {
        await ensureAutomationTables(env);
        const b = await request.json();
        if (!b.name || !Array.isArray(b.steps) || b.steps.length === 0) {
          return Response.json({ ok: false, error: 'يجب تحديد الاسم وخطوة واحدة على الأقل.' }, { status: 400, headers: cors });
        }
        const id = b.id || 'wf-' + Date.now();
        await env.DB.prepare(
          'INSERT OR REPLACE INTO workflows (id, name, trigger_type, trigger_key, steps_json, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).bind(id, String(b.name).trim(), b.trigger_type || 'manual', b.trigger_key || id, JSON.stringify(b.steps), b.enabled === false ? 0 : 1, new Date().toISOString()).run();
        return Response.json({ ok: true, id }, { headers: cors });
      }

      if (url.pathname === '/api/workflows' && request.method === 'DELETE') {
        await ensureAutomationTables(env);
        const id = url.searchParams.get('id');
        if (id) await env.DB.prepare('DELETE FROM workflows WHERE id = ?').bind(id).run();
        return Response.json({ ok: true }, { headers: cors });
      }

      if (url.pathname === '/api/workflows/run' && request.method === 'POST') {
        await ensureAutomationTables(env);
        const b = await request.json().catch(() => ({}));
        const wf = await env.DB.prepare('SELECT * FROM workflows WHERE id = ?').bind(b.id || b.workflowId || '').first();
        if (!wf) return Response.json({ ok: false, error: 'سير العمل غير موجود.' }, { status: 404, headers: cors });
        const run = await runWorkflow(env, wf, b.payload || {});
        return Response.json({ ok: true, run }, { headers: cors });
      }

      // === 5) مسارات لوحة المالك الأساسية ===
      if (url.pathname === '/api/bootstrap' && request.method === 'GET') {
        await ensureSignalsTable(env);
        await ensureAutomationTables(env);
        const [appsRes, sigRes, bcastRes, agentsRes, logsRes, wfRes] = await Promise.all([
          env.DB.prepare('SELECT * FROM apps').all(),
          env.DB.prepare('SELECT * FROM app_signals').all(),
          env.DB.prepare('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT 50').all(),
          env.DB.prepare('SELECT * FROM agents').all(),
          env.DB.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50').all(),
          env.DB.prepare('SELECT COUNT(*) AS cnt FROM workflows').first()
        ]);
        const apps = appsRes.results || [];
        const signals = sigRes.results || [];
        const sigMap = Object.fromEntries(signals.map(s => [s.app_id, s]));
        const appsWithSignals = apps.map(a => ({
          ...a,
          lastSeen: sigMap[a.id]?.last_seen || null,
          reloadAt: sigMap[a.id]?.reload_at || null
        }));
        const broadcasts = bcastRes.results || [];
        const agents = agentsRes.results || [];
        const logs = logsRes.results || [];
        const news = broadcasts.map(b => ({
          ...b,
          targets: b.targets === 'all' ? 'all' : JSON.parse(b.targets || '[]'),
          date: (b.created_at || '').slice(11, 16)
        }));
        return Response.json({
          apps: appsWithSignals,
          news,
          agents,
          auditLogs: logs,
          workflowsCount: wfRes?.cnt || 0,
          authEnabled: Boolean(env.OWNER_TOKEN),
          tablesCount: 7,
          rowsCount: apps.length + broadcasts.length + agents.length + logs.length + signals.length + (wfRes?.cnt || 0),
          usedMb: 12
        }, { headers: cors });
      }

      if (url.pathname === '/api/apps' && request.method === 'POST') {
        const a = await request.json();
        await env.DB.prepare(
          'INSERT OR REPLACE INTO apps (id, name, category, version, status, url, iconUrl, users, opsToday) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(a.id, a.name, a.category || 'عام', a.version || 'v1.0', a.status || 'active', a.url || '', a.iconUrl || '', a.users || 0, a.opsToday || 0).run();
        await env.DB.prepare('INSERT INTO audit_logs (id, actor, action, target, type) VALUES (?, ?, ?, ?, ?)')
          .bind('log-' + Date.now(), 'المالك', 'تحديث تطبيق: ' + (a.status === 'paused' ? 'إيقاف' : 'تشغيل/حفظ'), a.name || a.id, 'info').run();
        return Response.json({ ok: true }, { headers: cors });
      }

      if (url.pathname === '/api/apps' && request.method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (id) {
          await env.DB.prepare('DELETE FROM apps WHERE id = ?').bind(id).run();
          await env.DB.prepare('INSERT INTO audit_logs (id, actor, action, target, type) VALUES (?, ?, ?, ?, ?)')
            .bind('log-' + Date.now(), 'المالك', 'حذف تطبيق', id, 'warn').run();
        }
        return Response.json({ ok: true }, { headers: cors });
      }

      if (url.pathname === '/api/agents' && request.method === 'POST') {
        const g = await request.json();
        await env.DB.prepare(
          'INSERT OR REPLACE INTO agents (id, name, role, status) VALUES (?, ?, ?, ?)'
        ).bind(g.id, g.name, g.role, g.status || 'active').run();
        return Response.json({ ok: true }, { headers: cors });
      }

      if (url.pathname === '/api/broadcast' && request.method === 'POST') {
        const data = await request.json();
        const targetsStr = data.targets === 'all' ? 'all' : JSON.stringify(data.targets || []);
        await env.DB.prepare(
          'INSERT OR REPLACE INTO broadcasts (id, title, body, targets, priority, author) VALUES (?, ?, ?, ?, ?, ?)'
        ).bind(data.id || 'b-' + Date.now(), data.title, data.body, targetsStr, data.priority || 'normal', data.author || 'المالك').run();
        await env.DB.prepare('INSERT INTO audit_logs (id, actor, action, target, type) VALUES (?, ?, ?, ?, ?)')
          .bind('log-' + Date.now(), data.author || 'المالك', 'بث إشعار: ' + (data.title || ''), targetsStr, 'info').run();
        return Response.json({ ok: true }, { headers: cors });
      }

      if (url.pathname === '/api/broadcast' && request.method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (id) {
          await env.DB.prepare('DELETE FROM broadcasts WHERE id = ?').bind(id).run();
          await env.DB.prepare('INSERT INTO audit_logs (id, actor, action, target, type) VALUES (?, ?, ?, ?, ?)')
            .bind('log-' + Date.now(), 'المالك', 'حذف إشعار', id, 'info').run();
        }
        return Response.json({ ok: true }, { headers: cors });
      }

      if (url.pathname === '/api/force-reload' && request.method === 'POST') {
        await ensureSignalsTable(env);
        const body = await request.json().catch(() => ({}));
        const target = body.appId || url.searchParams.get('app') || 'all';
        const now = new Date().toISOString();
        await env.DB.prepare(
          'INSERT INTO app_signals (app_id, reload_at) VALUES (?, ?) ON CONFLICT(app_id) DO UPDATE SET reload_at = excluded.reload_at'
        ).bind(target, now).run();
        await env.DB.prepare('INSERT INTO audit_logs (id, actor, action, target, type) VALUES (?, ?, ?, ?, ?)')
          .bind('log-' + Date.now(), 'المالك', 'إرسال أمر إعادة تحميل (Force Reload)', target, 'warn').run();
        return Response.json({ ok: true, appId: target, reloadAt: now }, { headers: cors });
      }

      // === 6) يامن (Groq السريع أولاً + Gemini احتياطي تلقائي) ===
      if (url.pathname === '/api/agent-run' && request.method === 'POST') {
        await ensureSignalsTable(env);
        const body = await request.json();
        const task = (body.task || '').trim();
        if (!task) return Response.json({ ok: false, error: 'المهمة فارغة' }, { status: 400, headers: cors });
        if (!env.GROQ_API_KEY && !env.GEMINI_API_KEY) {
          return Response.json({ ok: false, error: 'أضف GROQ_API_KEY أو GEMINI_API_KEY في إعدادات الـ Worker.' }, { status: 400, headers: cors });
        }

        const [appsRes, sigRes, bcastRes, logsRes] = await Promise.all([
          env.DB.prepare('SELECT id, name, status, version, opsToday FROM apps').all(),
          env.DB.prepare('SELECT app_id, last_seen FROM app_signals').all(),
          env.DB.prepare('SELECT id, title, priority, targets FROM broadcasts ORDER BY created_at DESC LIMIT 5').all(),
          env.DB.prepare('SELECT actor, action, target FROM audit_logs ORDER BY created_at DESC LIMIT 8').all()
        ]);
        const apps = appsRes.results || [];
        const sigMap = Object.fromEntries((sigRes.results || []).map(s => [s.app_id, s]));
        const nowMs = Date.now();
        const appsReport = apps.map(a => {
          const lastSeen = sigMap[a.id]?.last_seen || null;
          const minutesAgo = lastSeen ? Math.floor((nowMs - Date.parse(lastSeen)) / 60000) : null;
          const isStale = a.status === 'active' && (minutesAgo === null || minutesAgo > 30);
          return { id: a.id, name: a.name, status: a.status, ops: a.opsToday || 0, minAgo: minutesAgo, stale: isStale };
        });
        const broadcasts = bcastRes.results || [];
        const logs = logsRes.results || [];
        const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
        const historyText = history.length
          ? 'سياق آخر الرسائل:\n' + history.map(h => (h.role === 'owner' ? 'المالك: ' : 'يامن: ') + String(h.text || '').slice(0, 180)).join('\n')
          : '';

        const agentId = (body.agentId || '').trim();
        const agentName = (body.agentName || '').trim();
        const agentRole = (body.agentRole || '').trim();
        const agentSpecialty = (body.agentSpecialty || '').trim();
        const isSpecializedAgent = Boolean(agentId && agentId !== 'agent-7' && agentName);

        const teamCatalog = [
          'agent-1: مهندس التطبيقات (Frontend/PWA/JS)',
          'agent-2: مهندس البيانات (D1/SQL/APIs)',
          'agent-3: مراقب الجودة والاختبار (QA/Security)',
          'agent-4: مهندس الأتمتة (Workflows/Webhooks)',
          'agent-5: خبير الوثائق والإدارة (Docs/Governance)',
          'agent-6: محلل الأعمال والبيانات (KPIs/Analytics)',
          'agent-7: المدير العام – يامن (قيادة الفريق)',
          'agent-8: مانيوس – الذراع التنفيذي (التنفيذ متعدد الخطوات)'
        ].join(' | ');

        const systemPrompt = isSpecializedAgent ? [
          `أنت ${agentName} ضمن فريق وكلاء منظومة المستقبل (المالك: محمد مصطفى بله).`,
          `دورك: ${agentRole || 'وكيل متخصص'} | تخصصك: ${agentSpecialty || 'عام'}.`,
          'قواعد الرد:',
          '1. ادخل مباشرة في التحليل والتقرير العملي من أول كلمة بدون ترحيب.',
          '2. قدّم تقريراً مختصراً ومرتباً (3 إلى 5 نقاط قصيرة أو سطور واضحة) مناسب للقراءة الصوتية المباشرة.',
          '3. أجب JSON فقط: {"reply":"تقريرك العملي","suggestedAction":null}',
          'التطبيقات: ' + JSON.stringify(appsReport)
        ].join('\n') : [
          'أنت يامن، مدير العمليات الذكي وقائد فريق الوكلاء لمنظومة المستقبل (المالك: محمد مصطفى بله).',
          'قواعد الرد الصارمة:',
          '1. ادخل في الإجابة مباشرة من أول كلمة. ممنوع تماماً قول «أهلاً بك» أو «مرحباً» أو «أنا يامن» أو أي ترحيب متكرر (إلا إذا كانت رسالة المالك تحية فقط).',
          '2. اكتب بعربية طبيعية سريعة ومختصرة جداً (1 إلى 4 أسطر واضحة بدون حشو).',
          '3. إذا سأل المالك سؤالاً عادياً اجعل suggestedAction = null. وإذا طلب إجراءً (إيقاف/تشغيل تطبيق، بث إشعار، حذف إشعار، Force Reload، أو إسناد مهمة لأحد الوكلاء الـ8) املأ suggestedAction ليوافق عليه.',
          '4. نبّه باختصار فقط إذا سأل عن حالة المنظومة وكان هناك تطبيق active و stale = true.',
          'فريق الوكلاء المتاح: ' + teamCatalog,
          'التطبيقات: ' + JSON.stringify(appsReport),
          'الإشعارات: ' + JSON.stringify(broadcasts),
          'آخر السجل: ' + JSON.stringify(logs),
          'أجب JSON فقط:',
          '{"reply":"إجابتك المباشرة","suggestedAction":null}',
          'أنواع suggestedAction المسموحة:',
          '- {"type":"toggle_app","appId":"...","appName":"...","status":"paused|active"}',
          '- {"type":"broadcast","title":"...","body":"...","targets":"all أو [\\"appId\\"]","priority":"normal|important|urgent"}',
          '- {"type":"delete_broadcast","id":"...","title":"..."}',
          '- {"type":"force_reload","appId":"appId أو all","appName":"..."}',
          '- {"type":"assign_task","agentId":"agent-1..agent-8","agentName":"...","title":"عنوان المهمة","notes":"تفاصيل مختصرة"}'
        ].join('\n');

        let rawText = '';
        let usedModel = '';

        if (env.GROQ_API_KEY) {
          try {
            const gRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + env.GROQ_API_KEY
              },
              body: JSON.stringify({
                model: 'openai/gpt-oss-120b',
                messages: [
                  { role: 'system', content: systemPrompt },
                  { role: 'user', content: (historyText ? historyText + '\n\n' : '') + 'المالك: ' + task }
                ],
                temperature: 0.35,
                max_tokens: 320,
                response_format: { type: 'json_object' }
              })
            });
            if (gRes.ok) {
              const gJson = await gRes.json();
              rawText = gJson?.choices?.[0]?.message?.content || '';
              if (rawText) usedModel = 'groq:gpt-oss-120b';
            }
          } catch {}
        }

        if (!rawText && env.GEMINI_API_KEY) {
          const aiRes = await fetch(
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + env.GEMINI_API_KEY,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: systemPrompt + (historyText ? '\n\n' + historyText : '') + '\n\nالمالك: ' + task }] }],
                generationConfig: {
                  responseMimeType: 'application/json',
                  temperature: 0.35,
                  maxOutputTokens: 320
                }
              })
            }
          );
          const aiJson = await aiRes.json();
          if (!aiRes.ok) {
            return Response.json({ ok: false, error: 'خطأ من Gemini: ' + (aiJson?.error?.message || aiRes.status) }, { status: 500, headers: cors });
          }
          rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          usedModel = 'gemini-3.5-flash-lite';
        }

        if (!rawText) {
          return Response.json({ ok: false, error: 'لا يوجد رد من Groq أو Gemini.' }, { status: 500, headers: cors });
        }

        let result = {};
        try { result = JSON.parse(rawText); } catch { result = { reply: rawText, suggestedAction: null }; }
        result.model = usedModel;

        await env.DB.prepare('INSERT INTO audit_logs (id, actor, action, target, type) VALUES (?, ?, ?, ?, ?)')
          .bind('log-' + Date.now(), isSpecializedAgent ? agentName : 'يامن', task.slice(0, 120), isSpecializedAgent ? agentId : 'الوكيل الموحد', 'info').run();

        return Response.json({ ok: true, result }, { headers: cors });
      }

      return Response.json({
        ok: true,
        service: 'Future Owner Console API',
        authEnabled: Boolean(env.OWNER_TOKEN),
        automationReady: true
      }, { headers: cors });
    } catch (err) {
      return Response.json({ ok: false, error: err.message }, { status: 500, headers: cors });
    }
  }
};
