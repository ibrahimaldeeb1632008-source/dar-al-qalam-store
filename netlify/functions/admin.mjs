import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const SITE = process.env.URL || "https://dar-al-qalam.netlify.app";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function authed(password) {
  const expected = process.env.ADMIN_PASSWORD || "";
  if (!expected) return false;
  const a = Buffer.from(String(password || ""));
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function token() {
  return crypto.randomBytes(16).toString("hex");
}

async function listOrders() {
  const orders = getStore("orders");
  const { blobs } = await orders.list();
  const rows = [];
  for (const b of blobs) {
    const o = await orders.get(b.key, { type: "json" });
    if (o) rows.push(o);
  }
  rows.sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1));
  return rows;
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad_json" }, 400);
  }

  if (!authed(body.password)) return json({ error: "unauthorized" }, 401);

  const action = String(body.action || "");

  if (action === "list") {
    const rows = await listOrders();
    return json({
      ok: true,
      count: rows.length,
      orders: rows.map((o) => ({
        id: o.id,
        name: o.name,
        contact: o.contact,
        contactType: o.contactType,
        notes: o.notes,
        items: o.items,
        copies: o.copies,
        total: o.total,
        status: o.status,
        hasProof: o.hasProof,
        createdAt: o.createdAt,
        fulfilledAt: o.fulfilledAt || null,
        links: o.links || []
      }))
    });
  }

  if (action === "proof") {
    const id = String(body.orderId || "");
    if (!/^DAQ-[0-9]{6}-[A-Z0-9]{4}$/.test(id)) return json({ error: "bad_id" }, 400);
    const proofs = getStore("proofs");
    const entry = await proofs.getWithMetadata(`${id}.bin`, { type: "arrayBuffer" });
    if (!entry || !entry.data) return json({ error: "no_proof" }, 404);
    const b64 = Buffer.from(entry.data).toString("base64");
    return json({ ok: true, contentType: entry.metadata?.contentType || "image/jpeg", dataUrl: `data:${entry.metadata?.contentType || "image/jpeg"};base64,${b64}` });
  }

  if (action === "fulfill") {
    const id = String(body.orderId || "");
    const days = Math.max(1, Math.min(30, parseInt(body.days, 10) || 7));
    const uses = Math.max(1, Math.min(20, parseInt(body.uses, 10) || 3));

    const orders = getStore("orders");
    const order = await orders.get(`${id}.json`, { type: "json" });
    if (!order) return json({ error: "not_found" }, 404);

    const tokens = getStore("tokens");
    const books = getStore("books");
    const expiresAt = new Date(Date.now() + days * 86400000).toISOString();

    const links = [];
    const missing = [];
    for (const it of order.items) {
      const head = await books.get(`${it.slug}.pdf`, { type: "arrayBuffer" });
      if (!head) { missing.push(it.slug); continue; }
      const t = token();
      await tokens.setJSON(`${t}.json`, {
        orderId: order.id,
        slug: it.slug,
        title: it.title,
        expiresAt,
        usesLeft: uses
      });
      links.push({ slug: it.slug, title: it.title, url: `${SITE}/d/${t}`, expiresAt, uses });
    }

    if (links.length === 0) {
      return json({ error: "no_files", missing }, 409);
    }

    order.status = "fulfilled";
    order.fulfilledAt = new Date().toISOString();
    order.links = links.map((l) => ({ slug: l.slug, title: l.title, url: l.url, expiresAt: l.expiresAt }));
    await orders.setJSON(`${order.id}.json`, order);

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

  if (action === "uploadStart") {
    const slug = String(body.slug || "");
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) return json({ error: "bad_slug" }, 400);
    const chunks = getStore("chunks");
    await chunks.setJSON(slug + ".meta.json", { slug, total: parseInt(body.total, 10) || 0, createdAt: new Date().toISOString() });
    return json({ ok: true, slug });
  }

  if (action === "uploadChunk") {
    const slug = String(body.slug || "");
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) return json({ error: "bad_slug" }, 400);
    const idx = parseInt(body.index, 10);
    const b64 = String(body.dataBase64 || "").replace(/^data:[^,]+,/, "");
    if (!b64 || !(idx >= 0)) return json({ error: "bad_chunk" }, 400);
    const chunks = getStore("chunks");
    const buf = Buffer.from(b64, "base64");
    await chunks.set(slug + "." + idx, buf, { metadata: { contentType: "application/octet-stream" } });
    return json({ ok: true, slug, index: idx, bytes: buf.byteLength });
  }

  if (action === "uploadFinish") {
    const slug = String(body.slug || "");
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) return json({ error: "bad_slug" }, 400);
    const chunks = getStore("chunks");
    const meta = await chunks.get(slug + ".meta.json", { type: "json" });
    const total = meta && meta.total ? meta.total : 0;
    if (!total) return json({ error: "no_meta" }, 400);
    const parts = [];
    for (let i = 0; i < total; i++) {
      const buf = await chunks.get(slug + "." + i, { type: "arrayBuffer" });
      if (!buf) return json({ error: "missing_chunk", index: i }, 400);
      parts.push(Buffer.from(buf));
    }
    const bytes = Buffer.concat(parts);
    const books = getStore("books");
    await books.set(slug + ".pdf", bytes, { metadata: { contentType: "application/pdf", uploadedAt: new Date().toISOString() } });
    for (let i = 0; i < total; i++) { try { await chunks.delete(slug + "." + i); } catch (e) {} }
    return json({ ok: true, slug, bytes: bytes.byteLength });
  }

  if (action === "upload") {
    const slug = String(body.slug || "");
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) return json({ error: "bad_slug" }, 400);
    const b64 = String(body.dataBase64 || "").replace(/^data:[^,]+,/, "");
    if (!b64) return json({ error: "no_data" }, 400);
    const bytes = Buffer.from(b64, "base64");
    if (bytes.byteLength > 25 * 1024 * 1024) return json({ error: "too_large" }, 413);
    const books = getStore("books");
    await books.set(`${slug}.pdf`, bytes, { metadata: { contentType: "application/pdf", uploadedAt: new Date().toISOString() } });
    return json({ ok: true, slug, bytes: bytes.byteLength });
  }

  if (action === "books") {
    const books = getStore("books");
    const { blobs } = await books.list();
    return json({ ok: true, books: blobs.map((b) => b.key) });
  }

  return json({ error: "unknown_action" }, 400);
};

export const config = { path: "/api/admin" };
