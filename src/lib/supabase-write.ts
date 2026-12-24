import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase";
import type { AdminSession } from "./supabase-auth";
import type { AppState, Category, Coupon, Order, Product, Zone } from "./types";

/**
 * Escrita do painel no Supabase EXISTENTE, com o token da sessão admin.
 * Nada é apagado do banco: produto/categoria/cupom/zona que sai da lista
 * local é DESATIVADO (is_active/active = false), nunca deletado.
 * Sem sessão admin o painel continua local (ver AdminSyncBar).
 */
type FetchFn = typeof fetch;

export const isUuid = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

const slugify = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "categoria";

/** Linha de `categories` a partir da categoria da loja (função pura). */
export function categoryToRow(category: Category): Record<string, unknown> {
  const row: Record<string, unknown> = {
    name: category.name,
    slug: slugify(category.name),
    position: category.order,
    active: category.active,
  };
  if (isUuid(category.id)) row.id = category.id;
  return row;
}

/**
 * Linha de `products` a partir do produto da loja (função pura).
 * Preço médio = preço da loja; preço grande = médio + adicional
 * "Tamanho grande" quando existir. Imagem de reserva (Unsplash) não é
 * gravada por cima de image_url real: só grava se não for fallback.
 */
export function productToRow(
  product: Product,
  extras: AppState["extras"],
): Record<string, unknown> {
  const grande = extras.find(
    (e) => product.extraIds.includes(e.id) && e.name === "Tamanho grande",
  );
  const row: Record<string, unknown> = {
    category_id: product.categoryId,
    name: product.name,
    description: product.description,
    price_medium: product.price,
    price_large: grande ? Math.round((product.price + grande.price) * 100) / 100 : null,
    is_active: product.active,
    stock: product.stock,
    min_stock: product.minStock,
    cost: product.cost ?? 0,
    promo_price: product.promoPrice,
    badges: product.badges ?? [],
    featured: product.featured,
    kcal: product.kcal ?? null,
    prep_minutes: product.prepMinutes ?? null,
  };
  if (isUuid(product.id)) row.id = product.id;
  if (product.image && !product.image.includes("images.unsplash.com"))
    row.image_url = product.image;
  return row;
}

export function couponToRow(coupon: Coupon): Record<string, unknown> {
  const row: Record<string, unknown> = {
    code: coupon.code.toUpperCase(),
    type: coupon.type,
    value: coupon.value,
    min_order: coupon.minOrder,
    expires_at: coupon.expiresAt || null,
    active: coupon.active,
    usage_limit: coupon.usageLimit,
    used_count: coupon.usedCount,
  };
  if (isUuid(coupon.id)) row.id = coupon.id;
  return row;
}

export function zoneToRow(zone: Zone): Record<string, unknown> {
  const row: Record<string, unknown> = {
    name: zone.name,
    fee: zone.fee,
    min_order: zone.minOrder,
    eta: zone.eta,
    active: zone.active,
  };
  if (isUuid(zone.id)) row.id = zone.id;
  return row;
}

async function rest(
  session: AdminSession,
  method: string,
  path: string,
  body: unknown,
  fetchFn: FetchFn,
): Promise<unknown> {
  const res = await fetchFn(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${session.accessToken}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Supabase ${method} ${path}: HTTP ${res.status} ${detail.slice(0, 180)}`);
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

async function fetchIds(
  session: AdminSession,
  table: string,
  fetchFn: FetchFn,
): Promise<string[]> {
  const rows = (await rest(session, "GET", `${table}?select=id`, undefined, fetchFn)) as
    | { id: string }[]
    | null;
  return (rows ?? []).map((r) => r.id);
}

/** Desativa no banco o que não está mais na lista local (nunca deleta). */
async function deactivateMissing(
  session: AdminSession,
  table: string,
  activeColumn: string,
  keepIds: string[],
  fetchFn: FetchFn,
): Promise<number> {
  const existing = await fetchIds(session, table, fetchFn);
  const missing = existing.filter((id) => !keepIds.includes(id));
  for (const id of missing) {
    await rest(
      session,
      "PATCH",
      `${table}?id=eq.${id}`,
      { [activeColumn]: false },
      fetchFn,
    );
  }
  return missing.length;
}

export interface SyncReport {
  categories: number;
  products: number;
  coupons: number;
  zones: number;
  deactivated: number;
  settings: boolean;
}

/**
 * Grava o estado atual do painel no banco: categorias, produtos (com
 * estoque), cupons, zonas e configurações. Itens novos criados no
 * painel (id local) são inseridos e o banco gera o UUID — recarregue a
 * loja depois para o cardápio voltar com os ids reais.
 * Produtos cuja categoria ainda não existe no banco (id local) são
 * pulados e contados no erro final, sem travar o restante.
 */
export async function syncAdminStateToSupabase(
  session: AdminSession,
  state: AppState,
  fetchFn: FetchFn = fetch,
): Promise<SyncReport> {
  if (session.role !== "admin")
    throw new Error("Sessão sem papel admin — o banco recusaria a escrita (RLS).");

  const report: SyncReport = {
    categories: 0,
    products: 0,
    coupons: 0,
    zones: 0,
    deactivated: 0,
    settings: false,
  };

  // Categorias primeiro (produtos apontam para elas).
  const categoryRows = state.categories.map(categoryToRow);
  if (categoryRows.length) {
    await rest(session, "POST", "categories?on_conflict=id", categoryRows, fetchFn);
    report.categories = categoryRows.length;
  }
  report.deactivated += await deactivateMissing(
    session,
    "categories",
    "active",
    state.categories.filter((c) => isUuid(c.id)).map((c) => c.id),
    fetchFn,
  );

  const knownCategoryIds = new Set(
    state.categories.filter((c) => isUuid(c.id)).map((c) => c.id),
  );
  const productRows = state.products
    .filter((p) => knownCategoryIds.has(p.categoryId))
    .map((p) => productToRow(p, state.extras));
  const skipped = state.products.length - productRows.length;
  if (productRows.length) {
    await rest(session, "POST", "products?on_conflict=id", productRows, fetchFn);
    report.products = productRows.length;
  }
  report.deactivated += await deactivateMissing(
    session,
    "products",
    "is_active",
    state.products.filter((p) => isUuid(p.id)).map((p) => p.id),
    fetchFn,
  );

  if (state.coupons.length) {
    await rest(
      session,
      "POST",
      "coupons?on_conflict=code",
      state.coupons.map(couponToRow),
      fetchFn,
    );
    report.coupons = state.coupons.length;
  }
  report.deactivated += await deactivateMissing(
    session,
    "coupons",
    "active",
    state.coupons.filter((c) => isUuid(c.id)).map((c) => c.id),
    fetchFn,
  );

  if (state.zones.length) {
    await rest(session, "POST", "delivery_zones?on_conflict=id", state.zones.map(zoneToRow), fetchFn);
    report.zones = state.zones.length;
  }
  report.deactivated += await deactivateMissing(
    session,
    "delivery_zones",
    "active",
    state.zones.filter((z) => isUuid(z.id)).map((z) => z.id),
    fetchFn,
  );

  await rest(
    session,
    "PATCH",
    "store_settings?id=eq.1",
    { data: state.settings, updated_at: new Date().toISOString() },
    fetchFn,
  );
  report.settings = true;

  if (skipped > 0)
    throw new Error(
      `Gravado, mas ${skipped} produto(s) ficaram de fora: a categoria deles ainda não existe no banco. Recarregue a loja e salve de novo.`,
    );
  return report;
}

// ---------------------------------------------------------------------
// Pedidos — mapeamento PREPARADO, inserção NÃO ativada.
//
// Descoberto por leitura (select de colunas, sem inserir nada):
//   orders: id, customer_name, customer_phone, status (enum
//     order_status_enum — valores NÃO descobertos: 'novo', 'pending',
//     'confirmed', 'preparing', 'delivered', 'cancelled' etc. foram
//     recusados), total, subtotal, delivery_fee, payment_method,
//     change_for, delivery_type, delivery_address (texto), created_at,
//     updated_at.
//   order_items: id, order_id, product_id, quantity, unit_price,
//     notes, size (texto), subtotal.
//
// TODO (Gabriel/Mestre, antes de ativar): confirmar os valores do enum
// order_status_enum e as políticas de INSERT de orders/order_items
// (Table Editor > orders, ou SQL: select enum_range(null::order_status_enum)).
// Sem isso, inserir poderia falhar ou gravar status errado no banco real,
// por isso placeOrder continua local e esta função não é chamada.
// ---------------------------------------------------------------------
export function orderToRows(order: Order): {
  orderRow: Record<string, unknown>;
  itemRows: Record<string, unknown>[];
} {
  const address = [order.address, order.zoneName].filter(Boolean).join(" · ");
  return {
    orderRow: {
      customer_name: order.customerName,
      customer_phone: order.phone,
      // status omitido de propósito: enum desconhecido (ver TODO acima);
      // ao ativar, mapear order.status para o valor real do enum.
      total: order.total,
      subtotal: order.subtotal,
      delivery_fee: order.fee,
      payment_method: order.payment,
      change_for: order.changeFor ?? null,
      delivery_type: order.mode,
      delivery_address: address,
    },
    itemRows: order.items
      .filter((item) => isUuid(item.productId))
      .map((item) => ({
        product_id: item.productId,
        quantity: item.qty,
        unit_price: item.unitPrice,
        notes: [item.extras.map((e) => e.name).join(", "), item.obs]
          .filter(Boolean)
          .join(" · "),
        size: item.extras.some((e) => e.name === "Tamanho grande")
          ? "grande"
          : "medio",
        subtotal: Math.round(item.unitPrice * item.qty * 100) / 100,
      })),
  };
}
