import { getStore } from "@netlify/blobs";

const SITE = process.env.URL || "https://dar-al-qalam.netlify.app";
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function orderId() {
  const d = new Date();
  const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `DAQ-${ymd}-${rnd}`;
}

function parseDataUrl(dataUrl) {
  const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ""));
  if (!m) return null;
  const bytes = Uint8Array.from(atob(m[2].replace(/\s/g, "")), (c) => c.charCodeAt(0));
  return { contentType: m[1], bytes };
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad_json" }, 400);
  }

  const name = String(body.name || "").trim().slice(0, 80);
  const contact = String(body.contact || "").trim().slice(0, 120);
  const contactType = body.contactType === "email" ? "email" : "whatsapp";
  const notes = String(body.notes || "").trim().slice(0, 500);
  const items = Array.isArray(body.items) ? body.items : [];

  if (!name || !contact || items.length === 0) {
    return json({ error: "missing_fields" }, 400);
  }

  // الأسعار والكتب بتتحسب على السيرفر من الكتالوج، مش من المتصفح
  let catalog;
  try {
    const r = await fetch(new URL("/catalog.json", SITE).toString());
    catalog = await r.json();
  } catch {
    return json({ error: "catalog_unavailable" }, 503);
  }

  const pricing = catalog.pricing || { single: 100, additional: 50 };
  const bySlug = new Map(catalog.books.map((b) => [b.slug, b]));

  const lines = [];
  let copies = 0;
  for (const it of items) {
    const book = bySlug.get(String(it.slug));
    const qty = Math.max(0, Math.min(20, parseInt(it.qty, 10) || 0));
    if (!book || qty === 0) continue;
    lines.push({ slug: book.slug, title: book.title, qty });
    copies += qty;
  }
  if (lines.length === 0) return json({ error: "no_valid_items" }, 400);

  const total = pricing.single + pricing.additional * (copies - 1);
  const id = orderId();

  let proof = null;
  if (body.proof) {
    const parsed = parseDataUrl(body.proof);
    if (!parsed) return json({ error: "bad_proof" }, 400);
    if (parsed.bytes.byteLength > MAX_PROOF_BYTES) return json({ error: "proof_too_large" }, 413);
    proof = parsed;
  }

  const order = {
    id,
    name,
    contact,
    contactType,
    notes,
    items: lines,
    copies,
    total,
    currency: catalog.site?.currency || "ج.م",
    status: "pending",
    hasProof: Boolean(proof),
    createdAt: new Date().toISOString()
  };

  const orders = getStore("orders");
  const proofs = getStore("proofs");

  if (proof) {
    await proofs.set(`${id}.bin`, proof.bytes, { metadata: { contentType: proof.contentType } });
  }
  await orders.setJSON(`${id}.json`, order);

  return json({
    ok: true,
    orderId: id,
    total,
    copies,
    items: lines,
    summary: lines.map((l) => `${l.title} × ${l.qty}`).join("، ")
  });
};

export const config = { path: "/api/order" };
