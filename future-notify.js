(function () {
  var script = document.currentScript;
  if (!script) return;
  var appId = script.getAttribute('data-app-id') || 'all';
  var apiBase = (script.getAttribute('data-api') || '').replace(/\/+$/, '');
  if (!apiBase) return;

  function renderBanner(item) {
    var old = document.getElementById('future-broadcast-bar');
    if (old) old.remove();
    var dismissed = [];
    try { dismissed = JSON.parse(localStorage.getItem('future_dismissed_ids') || '[]'); } catch (e) {}
    if (dismissed.indexOf(item.id) !== -1) return;

    var bar = document.createElement('div');
    bar.id = 'future-broadcast-bar';
    var bg = item.priority === 'urgent' ? '#e41e3f' : item.priority === 'important' ? '#d97706' : '#1877f2';
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:' + bg + ';color:#fff;padding:10px 14px;font-family:Segoe UI,Tahoma,Arial,sans-serif;direction:rtl;display:flex;align-items:center;justify-content:space-between;gap:10px;box-shadow:0 4px 16px rgba(0,0,0,0.2);font-size:13px;';
    bar.innerHTML = '<div><strong>🔔 ' + escapeText(item.title) + ':</strong> ' + escapeText(item.body) + '</div>' +
      '<button id="future-broadcast-close" style="background:rgba(255,255,255,0.22);border:none;color:#fff;border-radius:8px;padding:4px 10px;cursor:pointer;font-weight:bold;">إغلاق</button>';
    document.body.prepend(bar);
    document.getElementById('future-broadcast-close').onclick = function () {
      bar.remove();
      dismissed.push(item.id);
      try { localStorage.setItem('future_dismissed_ids', JSON.stringify(dismissed.slice(-50))); } catch (e) {}
    };
  }

  function escapeText(s) {
    return String(s || '').replace(/[&<>"']/g, function (m) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m];
    });
  }

  function check() {
    fetch(apiBase + '/api/notifications?app=' + encodeURIComponent(appId))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && Array.isArray(data.items) && data.items.length > 0) {
          renderBanner(data.items[0]);
        }
      })
      .catch(function () {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check);
  else check();
  setInterval(check, 60000);
})();
