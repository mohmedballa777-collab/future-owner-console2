// كود ربط التطبيق الفرعي (مثل: المستودعاتية) لإرسال الأرقام الحقيقية للوحة المالك المركزية
// ضع هذا الكود داخل Cloudflare Worker الخاص بالتطبيق الفرعي أو داخل مهمة دورية

async function reportMetricsToFutureConsole({
  appId,        // مثال: 'warehouses'
  companies,    // عدد الشركات الفعلي
  users,        // عدد المستخدمين الفعلي
  opsToday,     // عدد العمليات اليوم
  errorsToday,  // عدد الأخطاء اليوم (اختياري)
  lastError,    // آخر رسالة خطأ (اختياري)
  secret        // نفس APP_METRICS_SECRET أو WEBHOOK_SECRET أو OWNER_TOKEN في future-owner-api2
}) {
  const res = await fetch('https://future-owner-api2.mohmedballa777.workers.dev/api/app-metrics', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Secret': secret
    },
    body: JSON.stringify({
      appId,
      companies: Number(companies || 0),
      users: Number(users || 0),
      opsToday: Number(opsToday || 0),
      errorsToday: Number(errorsToday || 0),
      lastError: String(lastError || '')
    })
  });
  return res.json();
}
