const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

const slugify = (s) =>
  s.toLowerCase().trim().replace(/[^a-z0-9\u0400-\u04FF]+/g, "-").replace(/^-+|-+$/g, "");

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/products") {
      if (request.method === "POST") return createProduct(request, env);
      if (request.method === "GET") return listProducts(env);
      return json({ error: "method_not_allowed" }, 405);
    }

    return env.ASSETS.fetch(request);
  },
};

async function createProduct(request, env) {
  let p;
  try {
    p = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const title = String(p.title ?? "").trim();
  if (!title) return json({ error: "title_required" }, 400);

  const id = String(p.id ?? crypto.randomUUID());
  const slug = String(p.slug ?? slugify(title));
  const pr = p.pricing ?? {};
  const inv = p.inventory ?? {};
  const sh = p.shipping ?? {};

  try {
    await env.DB.prepare(
      `INSERT INTO products (
         id, sku, gtin, title, slug, brand,
         category, description,
         base_price, sale_price, cost_price, tax_rate,
         inventory_status, quantity, track_quantity, allow_backorder,
         weight_grams, dimensions,
         media, attributes, variants, tags,
         is_active, created_at
       ) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24)`
    )
      .bind(
        id,
        p.sku ?? null,
        p.gtin ?? null,
        title,
        slug,
        p.brand ?? null,
        JSON.stringify(p.category ?? {}),
        JSON.stringify(p.description ?? {}),
        Number(pr.base_price ?? 0),
        pr.sale_price ?? null,
        pr.cost_price ?? null,
        Number(pr.tax_rate ?? 0),
        inv.status ?? "in_stock",
        Number(inv.quantity ?? 0),
        inv.track_quantity === false ? 0 : 1,
        inv.allow_backorder ? 1 : 0,
        Number(sh.weight_grams ?? 0),
        JSON.stringify(sh.dimensions_cm ?? {}),
        JSON.stringify(p.media ?? {}),
        JSON.stringify(p.attributes ?? {}),
        JSON.stringify(p.variants ?? []),
        JSON.stringify(p.tags ?? []),
        p.is_active === false ? 0 : 1,
        p.created_at ?? new Date().toISOString()
      )
      .run();
  } catch (e) {
    const msg = String(e.message ?? e);
    if (msg.includes("UNIQUE")) return json({ error: "duplicate", detail: msg }, 409);
    return json({ error: "db_error", detail: msg }, 500);
  }

  return json({ id, slug }, 201);
}

async function listProducts(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, sku, title, slug, base_price, quantity, is_active, created_at
       FROM products ORDER BY created_at DESC LIMIT 100`
  ).all();
  return json({ products: results });
}
