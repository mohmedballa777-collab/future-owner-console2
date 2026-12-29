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
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Owner-Token'
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    try {
      // === مسارات عامة للتطبيقات المتصلة ===
      if (url.pathname === '/future-connect.js' && request.method === 'GET') {
        return new Response(CONNECTOR_JS, {
          headers: { ...cors, 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
        });
      }

      if (url.pathname === '/api/app-sync' && request.method === 'GET') {
        await ensureSignalsTable(env);
        const appId = url.searchParams.get('app') || 'all';
        const appRow = await env.DB.prepare('SELECT id, name, status, version FROM apps WHERE id = ?').bind(appId).first();
        const sigRow = await env.DB.prepare('SELECT reload_at FROM app_signals WHERE app_id = ?').bind(appId).first();
        const globalSig = await env.DB.prepare('SELECT reload_at FROM app_signals WHERE app_id = ?').bind('all').first();
        const rows = (await env.DB.prepare('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT 20').all()).results || [];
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
          await env.DB.prepare('UPDATE apps SET opsToday = COALESCE(opsToday, 0) + 1 WHERE id = ?').bind(appId).run();
          await env.DB.prepare(
            'INSERT INTO app_signals (app_id, last_seen) VALUES (?, ?) ON CONFLICT(app_id) DO UPDATE SET last_seen = excluded.last_seen'
          ).bind(appId, now).run();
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

      // === حماية مسارات المالك بـ OWNER_TOKEN (تتفعّل تلقائياً فور إضافة Secret) ===
      const authError = checkOwnerAuth(request, env, cors);
      if (authError) return authError;

      if (url.pathname === '/api/bootstrap' && request.method === 'GET') {
        await ensureSignalsTable(env);
        const apps = (await env.DB.prepare('SELECT * FROM apps').all()).results || [];
        const signals = (await env.DB.prepare('SELECT * FROM app_signals').all()).results || [];
        const sigMap = Object.fromEntries(signals.map(s => [s.app_id, s]));
        const appsWithSignals = apps.map(a => ({
          ...a,
          lastSeen: sigMap[a.id]?.last_seen || null,
          reloadAt: sigMap[a.id]?.reload_at || null
        }));
        const broadcasts = (await env.DB.prepare('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT 50').all()).results || [];
        const agents = (await env.DB.prepare('SELECT * FROM agents').all()).results || [];
        const logs = (await env.DB.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50').all()).results || [];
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
          authEnabled: Boolean(env.OWNER_TOKEN),
          tablesCount: 5,
          rowsCount: apps.length + broadcasts.length + agents.length + logs.length + signals.length,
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

      if (url.pathname === '/api/agent-run' && request.method === 'POST') {
        await ensureSignalsTable(env);
        const body = await request.json();
        const task = (body.task || '').trim();
        if (!task) return Response.json({ ok: false, error: 'المهمة فارغة' }, { status: 400, headers: cors });
        if (!env.GEMINI_API_KEY) {
          return Response.json({ ok: false, error: 'المفتاح السري GEMINI_API_KEY غير مضاف في إعدادات الـ Worker.' }, { status: 400, headers: cors });
        }

        const apps = (await env.DB.prepare('SELECT id, name, status, version, opsToday FROM apps').all()).results || [];
        const signals = (await env.DB.prepare('SELECT app_id, last_seen, reload_at FROM app_signals').all()).results || [];
        const sigMap = Object.fromEntries(signals.map(s => [s.app_id, s]));
        const nowMs = Date.now();
        const appsReport = apps.map(a => {
          const lastSeen = sigMap[a.id]?.last_seen || null;
          const minutesAgo = lastSeen ? Math.floor((nowMs - Date.parse(lastSeen)) / 60000) : null;
          const isStale = a.status === 'active' && (minutesAgo === null || minutesAgo > 30);
          return { ...a, lastSeen, minutesAgo, isStale };
        });

        const broadcasts = (await env.DB.prepare('SELECT id, title, body, priority, targets, created_at FROM broadcasts ORDER BY created_at DESC LIMIT 10').all()).results || [];
        const logs = (await env.DB.prepare('SELECT actor, action, target, type, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 15').all()).results || [];

        const systemPrompt = [
          'أنت يامن (Yamen)، الوكيل الموحّد ومدير العمليات الذكي لمنظومة المستقبل (Future System).',
          'المالك وصاحب القرار النهائي هو محمد مصطفى بله.',
          'أسلوبك: عربي واضح، عملي، ودّي، ومختصر جداً ليناسب شاشة الجوال (3 إلى 6 أسطر كحد أقصى إلا إذا طلب تفصيلاً).',
          'قواعد ذكية:',
          '- فرّق بدقة بين الأسئلة العادية/التحيات (اجعل suggestedAction = null) وبين أوامر التحكم التي تحتاج موافقة المالك (املأ suggestedAction).',
          '- راجع حقل isStale في بيانات التطبيقات: إذا كان هناك تطبيق active و isStale = true ولم يرسل نبضة heartbeat منذ أكثر من 30 دقيقة أو لم يرسل أبداً، نبّه المالك باختصار.',
          '- لا تنفذ شيئاً بنفسك أبداً؛ أنت تقترح suggestedAction ليضغط المالك «اعتماد وتنفيذ».',
          'التطبيقات الحالية مع حالة الـ Heartbeat: ' + JSON.stringify(appsReport),
          'آخر الإشعارات (مع id للحذف): ' + JSON.stringify(broadcasts),
          'آخر سجل التدقيق: ' + JSON.stringify(logs),
          'أجب بصيغة JSON فقط بدون أي نص خارجها:',
          '{"reply":"ردك بالعربية","suggestedAction":null}',
          'الأشكال المسموحة فقط لـ suggestedAction:',
          '1) إيقاف أو تشغيل تطبيق: {"type":"toggle_app","appId":"معرف التطبيق","appName":"اسم التطبيق","status":"paused أو active"}',
          '2) بث إشعار عام أو لتطبيق محدد: {"type":"broadcast","title":"عنوان","body":"نص","targets":"all أو [\"معرف_التطبيق\"]","priority":"normal أو important أو urgent"}',
          '3) حذف إشعار قديم: {"type":"delete_broadcast","id":"معرف_الإشعار","title":"عنوان الإشعار"}',
          '4) إعادة تحميل تطبيق عن بُعد (Force Reload): {"type":"force_reload","appId":"معرف_التطبيق أو all","appName":"اسم التطبيق أو كل التطبيقات"}'
        ].join('\n');

        const aiRes = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + env.GEMINI_API_KEY,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: systemPrompt + '\n\nأمر المالك: ' + task }] }],
              generationConfig: { responseMimeType: 'application/json' }
            })
          }
        );

        const aiJson = await aiRes.json();
        if (!aiRes.ok) {
          return Response.json({ ok: false, error: 'خطأ من Gemini: ' + (aiJson?.error?.message || aiRes.status) }, { status: 500, headers: cors });
        }

        const rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        let result = {};
        try { result = JSON.parse(rawText); } catch { result = { reply: rawText || 'لم يصل رد من Gemini.', suggestedAction: null }; }

        await env.DB.prepare('INSERT INTO audit_logs (id, actor, action, target, type) VALUES (?, ?, ?, ?, ?)')
          .bind('log-' + Date.now(), 'يامن', task.slice(0, 120), 'الوكيل الموحد', 'info').run();

        return Response.json({ ok: true, result }, { headers: cors });
      }

      return Response.json({ ok: true, service: 'Future Owner Console API', authEnabled: Boolean(env.OWNER_TOKEN) }, { headers: cors });
    } catch (err) {
      return Response.json({ ok: false, error: err.message }, { status: 500, headers: cors });
    }
  }
};
