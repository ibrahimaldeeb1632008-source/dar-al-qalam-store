// Cloudflare Pages Function — GET /d/<token>
function html(title, body, status = 200) {
  return new Response(
    `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<style>
body{background:#07070a;color:#f4efe4;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;line-height:1.9;margin:0;display:grid;place-items:center;min-height:100vh;padding:1.5rem}
.card{max-width:30rem;border:1px solid rgba(216,178,94,.35);border-radius:8px;padding:1.6rem;background:rgba(216,178,94,.06);text-align:center}
h1{font-size:1.25rem;color:#f2dda4;margin:0 0 .8rem}
p{margin:.5rem 0;color:#ded6c6}
</style></head><body><div class="card">${body}</div></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
  );
}

export async function onRequestGet(context) {
  const { params, env } = context;
  const t = String(params.token || "");
  if (!/^[A-Za-z0-9]{16,64}$/.test(t)) {
    return html("لينك غير صالح", "<h1>لينك غير صالح</h1><p>الرابط ناقص. اطلب لينك جديد من دار القلم.</p>", 400);
  }
  const raw = await env.DAQ_KV.get(`token:${t}`);
  if (!raw) return html("لينك غير معروف", "<h1>اللينك مش معروف</h1><p>يمكن اللينك اتغيّر أو الطلب اتلغى. كلمنا على واتساب وهنبعتلك لينك جديد.</p>", 404);
  const rec = JSON.parse(raw);
  if (new Date(rec.expiresAt).getTime() < Date.now()) {
    return html("انتهت صلاحية اللينك", `<h1>اللينك انتهت صلاحيته</h1><p>اللينك كان شغّال لحد ${rec.expiresAt.slice(0, 10)}. كلمنا على واتساب وهنبعتلك لينك جديد.</p>`, 410);
  }
  if (!rec.usesLeft || rec.usesLeft <= 0) {
    return html("اللينك اتستخدم", "<h1>اللينك خلص عدد مراته</h1><p>كلمنا على واتساب وهنبعتلك لينك جديد.</p>", 410);
  }
  const file = await env.DAQ_KV.get(`book:${rec.slug}`, { type: "arrayBuffer" });
  if (!file) return html("الملف مش موجود", "<h1>الملف مش متاح دلوقتي</h1><p>كلمنا على واتساب وهنبعتلك الملف.</p>", 404);
  rec.usesLeft -= 1;
  await env.DAQ_KV.put(`token:${t}`, JSON.stringify(rec));
  return new Response(file, {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${rec.slug}.pdf"`,
      "cache-control": "no-store"
    }
  });
}
