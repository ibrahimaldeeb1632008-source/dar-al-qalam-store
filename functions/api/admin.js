// Cloudflare Pages Function — POST /api/admin
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function authed(password, env) {
  const expected = env.ADMIN_PASSWORD || "";
  if (!expected) return false;
  const a = String(password || ""), b = String(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function b64ToBytes(b64) {
  const bin = atob(String(b64).replace(/^data:[^,]+,/, "").replace(/\s/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToB64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function token() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function listKeys(env, prefix) {
  const out = [];
  let cursor;
  do {
    const page = await env.DAQ_KV.list({ prefix, cursor });
    out.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return out;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  if (!authed(body.password, env)) return json({ error: "unauthorized" }, 401);

  const action = String(body.action || "");
  const KV = env.DAQ_KV;

  if (action === "list") {
    const keys = await listKeys(env, "order:");
    const rows = [];
    for (const k of keys) {
      const raw = await KV.get(k);
      if (raw) rows.push(JSON.parse(raw));
    }
    rows.sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1));
    return json({ ok: true, count: rows.length, orders: rows.map((o) => ({
      id: o.id, name: o.name, contact: o.contact, contactType: o.contactType, notes: o.notes,
      items: o.items, copies: o.copies, total: o.total, status: o.status, hasProof: o.hasProof,
      createdAt: o.createdAt, fulfilledAt: o.fulfilledAt || null, links: o.links || []
    })) });
  }

  if (action === "proof") {
    const id = String(body.orderId || "");
    if (!/^DAQ-[0-9]{6}-[A-Z0-9]{4}$/.test(id)) return json({ error: "bad_id" }, 400);
    const entry = await KV.getWithMetadata(`proof:${id}`, { type: "arrayBuffer" });
    if (!entry || !entry.value) return json({ error: "no_proof" }, 404);
    const ct = (entry.metadata && entry.metadata.contentType) || "image/jpeg";
    return json({ ok: true, contentType: ct, dataUrl: `data:${ct};base64,${bytesToB64(entry.value)}` });
  }

  if (action === "fulfill") {
    const id = String(body.orderId || "");
    const days = Math.max(1, Math.min(30, parseInt(body.days, 10) || 7));
    const uses = Math.max(1, Math.min(20, parseInt(body.uses, 10) || 3));
    const raw = await KV.get(`order:${id}`);
    if (!raw) return json({ error: "not_found" }, 404);
    const order = JSON.parse(raw);
    const bookKeys = new Set(await listKeys(env, "book:"));
    const expiresAt = new Date(Date.now() + days * 86400000).toISOString();
    const links = [], missing = [];
    for (const it of order.items) {
      if (!bookKeys.has(`book:${it.slug}`)) { missing.push(it.slug); continue; }
      const t = token();
      await KV.put(`token:${t}`, JSON.stringify({ orderId: order.id, slug: it.slug, title: it.title, expiresAt, usesLeft: uses }));
      links.push({ slug: it.slug, title: it.title, url: `${new URL(request.url).origin}/d/${t}`, expiresAt, uses });
    }
    if (links.length === 0) return json({ error: "no_files", missing }, 409);
    order.status = "fulfilled";
    order.fulfilledAt = new Date().toISOString();
    order.links = links.map((l) => ({ slug: l.slug, title: l.title, url: l.url, expiresAt: l.expiresAt }));
    await KV.put(`order:${order.id}`, JSON.stringify(order));
    const waText = [
      `السلام عليكم ${order.name}،`,
      `تم تأكيد طلبك رقم ${order.id} من دار القلم.`,
      ...links.map((l) => `${l.title}: ${l.url}`),
      `اللينك شغّال ${days} يوم / ${uses} تحميلات.`,
      `أي مشكلة كلمنا على واتساب.`
    ].join("\n");
    const digits = order.contact.replace(/[^\d]/g, "").replace(/^0+/, "");
    const wa = order.contactType === "whatsapp" && digits ? `https://wa.me/20${digits}?text=${encodeURIComponent(waText)}` : null;
    return json({ ok: true, orderId: order.id, links, missing, wa, waText, days, uses });
  }

  if (action === "upload") {
    const slug = String(body.slug || "");
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) return json({ error: "bad_slug" }, 400);
    if (!body.dataBase64) return json({ error: "no_data" }, 400);
    const bytes = b64ToBytes(body.dataBase64);
    await KV.put(`book:${slug}`, bytes, { metadata: { contentType: "application/pdf", uploadedAt: new Date().toISOString() } });
    return json({ ok: true, slug, bytes: bytes.byteLength });
  }

  if (action === "uploadStart") {
    const slug = String(body.slug || "");
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) return json({ error: "bad_slug" }, 400);
    await KV.put(`chunkmeta:${slug}`, JSON.stringify({ slug, total: parseInt(body.total, 10) || 0 }));
    return json({ ok: true, slug });
  }

  if (action === "uploadChunk") {
    const slug = String(body.slug || "");
    const idx = parseInt(body.index, 10);
    if (!/^[a-z0-9-]{2,40}$/.test(slug) || !(idx >= 0)) return json({ error: "bad_chunk" }, 400);
    if (!body.dataBase64) return json({ error: "no_data" }, 400);
    const bytes = b64ToBytes(body.dataBase64);
    await KV.put(`chunk:${slug}:${String(idx).padStart(3, "0")}`, bytes);
    return json({ ok: true, slug, index: idx, bytes: bytes.byteLength });
  }

  if (action === "uploadFinish") {
    const slug = String(body.slug || "");
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) return json({ error: "bad_slug" }, 400);
    const metaRaw = await KV.get(`chunkmeta:${slug}`);
    const total = metaRaw ? (JSON.parse(metaRaw).total || 0) : 0;
    if (!total) return json({ error: "no_meta" }, 400);
    const parts = [];
    let size = 0;
    for (let i = 0; i < total; i++) {
      const buf = await KV.get(`chunk:${slug}:${String(i).padStart(3, "0")}`, { type: "arrayBuffer" });
      if (!buf) return json({ error: "missing_chunk", index: i }, 400);
      parts.push(new Uint8Array(buf));
      size += buf.byteLength;
    }
    const all = new Uint8Array(size);
    let off = 0;
    for (const p of parts) { all.set(p, off); off += p.byteLength; }
    await KV.put(`book:${slug}`, all, { metadata: { contentType: "application/pdf", uploadedAt: new Date().toISOString() } });
    for (let i = 0; i < total; i++) { try { await KV.delete(`chunk:${slug}:${String(i).padStart(3, "0")}`); } catch (e) {} }
    return json({ ok: true, slug, bytes: size });
  }

  if (action === "books") {
    const keys = await listKeys(env, "book:");
    return json({ ok: true, books: keys.map((k) => k.replace("book:", "")) });
  }

  return json({ error: "unknown_action" }, 400);
}
