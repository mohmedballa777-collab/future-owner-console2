// نموذج API لربط لوحة المالك بقاعدة Cloudflare D1 (مفعّل به CORS)
// اربط قاعدة D1 باسم Binding: DB في إعدادات الـ Worker
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    // 1. استيراد البيانات للوحة المالك (GET /api/bootstrap)
    if (url.pathname === '/api/bootstrap' && request.method === 'GET') {
      const apps = (await env.DB.prepare('SELECT * FROM apps').all()).results || [];
      const broadcasts = (await env.DB.prepare('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT 50').all()).results || [];
      const agents = (await env.DB.prepare('SELECT * FROM agents').all()).results || [];
      const logs = (await env.DB.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50').all()).results || [];
      const news = broadcasts.map(b => ({
        ...b,
        targets: b.targets === 'all' ? 'all' : JSON.parse(b.targets || '[]'),
        date: (b.created_at || '').slice(11, 16)
      }));
      return Response.json({ apps, news, agents, auditLogs: logs, tablesCount: 4, rowsCount: apps.length + broadcasts.length + agents.length + logs.length, usedMb: 12 }, { headers: cors });
    }

    // 2. بث رسالة جديدة من المركز الإعلامي (POST /api/broadcast)
    if (url.pathname === '/api/broadcast' && request.method === 'POST') {
      const data = await request.json();
      const targetsStr = data.targets === 'all' ? 'all' : JSON.stringify(data.targets || []);
      await env.DB.prepare('INSERT INTO broadcasts (id, title, body, targets, priority, author) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(data.id || 'b-' + Date.now(), data.title, data.body, targetsStr, data.priority || 'normal', data.author || 'المالك')
        .run();
      return Response.json({ ok: true }, { headers: cors });
    }

    // 3. جلب الإشعارات لتطبيق محدد (GET /api/notifications?app=APP_ID)
    if (url.pathname === '/api/notifications' && request.method === 'GET') {
      const appId = url.searchParams.get('app') || 'all';
      const rows = (await env.DB.prepare('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT 20').all()).results || [];
      const items = rows.filter(r => {
        if (r.targets === 'all') return true;
        try { return JSON.parse(r.targets || '[]').includes(appId); } catch { return false; }
      });
      return Response.json({ items }, { headers: cors });
    }

    return Response.json({ ok: true, service: 'Future Owner Console API' }, { headers: cors });
  }
};
