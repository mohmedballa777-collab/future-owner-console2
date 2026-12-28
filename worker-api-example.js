export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    try {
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
        return Response.json({
          apps, news, agents, auditLogs: logs,
          tablesCount: 4,
          rowsCount: apps.length + broadcasts.length + agents.length + logs.length,
          usedMb: 12
        }, { headers: cors });
      }

      if (url.pathname === '/api/apps' && request.method === 'POST') {
        const a = await request.json();
        await env.DB.prepare(
          'INSERT OR REPLACE INTO apps (id, name, category, version, status, url, iconUrl, users, opsToday) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(a.id, a.name, a.category || 'عام', a.version || 'v1.0', a.status || 'active', a.url || '', a.iconUrl || '', a.users || 0, a.opsToday || 0).run();
        return Response.json({ ok: true }, { headers: cors });
      }

      if (url.pathname === '/api/apps' && request.method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (id) await env.DB.prepare('DELETE FROM apps WHERE id = ?').bind(id).run();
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
        return Response.json({ ok: true }, { headers: cors });
      }

      if (url.pathname === '/api/broadcast' && request.method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (id) await env.DB.prepare('DELETE FROM broadcasts WHERE id = ?').bind(id).run();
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

      return Response.json({ ok: true, service: 'Future Owner Console API' }, { headers: cors });
    } catch (err) {
      return Response.json({ ok: false, error: err.message }, { status: 500, headers: cors });
    }
  }
};
