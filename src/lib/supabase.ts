import type { Category, Coupon, Extra, Product, ProductBadge, Settings, Zone } from "./types";

/**
 * Leitura do cardápio no Supabase EXISTENTE do Gabriel (reaproveitando as
 * tabelas `categories` e `products` que já estavam lá — nada é apagado ou
 * renomeado). Somente leitura nesta fase: escrita do admin/pedidos exige
 * rodar `supabase/adaptacao.sql` + login admin (Supabase Auth).
 *
 * A publishable key é pública por design (a proteção é o RLS no banco),
 * por isso URL e chave ficam como padrão no código. Para apontar para
 * outro projeto, defina NEXT_PUBLIC_SUPABASE_URL e
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no ambiente — elas sobrescrevem
 * os padrões. A service_role/secret key NUNCA entra aqui nem no navegador.
 */
const DEFAULT_SUPABASE_URL = "https://lkkdfxiedmgfztmlmpsn.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_6zXQducI1aO0AWw3VMxRCQ_fz88f_rC";

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;

/** Linha da tabela `categories` existente. */
export interface SupabaseCategoryRow {
  id: string;
  name: string;
  slug?: string | null;
  position?: number | null;
  active?: boolean | null;
}

/**
 * Linha da tabela `products` existente. As colunas depois de `created_at`
 * só passam a existir após rodar `supabase/adaptacao.sql`; enquanto não
 * existirem, o mapeamento usa padrões seguros.
 */
export interface SupabaseProductRow {
  id: string;
  category_id: string;
  name: string;
  description?: string | null;
  price_medium: number | string;
  price_large?: number | string | null;
  image_url?: string | null;
  is_active?: boolean | null;
  created_at?: string | null;
  // Colunas aditivas (adaptacao.sql) — opcionais:
  stock?: number | null;
  min_stock?: number | null;
  cost?: number | string | null;
  promo_price?: number | string | null;
  badges?: string[] | null;
  featured?: boolean | null;
  kcal?: number | null;
  prep_minutes?: number | null;
}

export interface SupabaseCatalog {
  categories: Category[];
  products: Product[];
  extras: Extra[];
}

/** Estoque padrão enquanto `products` não tem coluna de estoque. */
export const DEFAULT_STOCK = 50;

const img = (id: string) =>
  `https://images.unsplash.com/${id}?q=80&w=900&auto=format&fit=crop`;

/** Imagem de reserva (Unsplash já usado no seed) quando image_url é null. */
export function fallbackImageForCategory(categoryName: string): string {
  const name = categoryName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (/salgado|coxinha|risole|empada|pastel/.test(name))
    return img("photo-1585325701956-60dd9c8553bc"); // empanados da casa
  if (/fritura|porc|batata|acompanhamento/.test(name))
    return img("photo-1573080496219-bb080dd4f877"); // fritas rústicas
  if (/petisco|frio|tabua|entrada/.test(name))
    return img("photo-1639024471283-03518883512d"); // anéis crocantes
  if (/bebida|suco|refrigerante|shake/.test(name))
    return img("photo-1554866585-cd94860890b7"); // refrigerante lata
  if (/sobremesa|doce|brownie/.test(name))
    return img("photo-1606313564200-e75d5e30476c"); // brownie
  if (/combo/.test(name)) return img("photo-1571091718767-18b5b1457add");
  return img("photo-1568901346375-23c9450c58cd"); // burger da casa
}

const toNumber = (v: number | string | null | undefined): number | null => {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

const round2 = (v: number) => Math.round(v * 100) / 100;

const KNOWN_BADGES: ProductBadge[] = ["mais-vendido", "novo", "veggie"];

/**
 * Converte as linhas do banco para o modelo da loja (função pura, testável):
 * - preço da loja = price_medium;
 * - price_large maior vira adicional gerado "Tamanho grande" com a diferença;
 * - image_url null usa imagem de reserva pela categoria;
 * - sem coluna de estoque, usa DEFAULT_STOCK para não travar a venda;
 * - featured: coluna quando existir; senão os 4 primeiros produtos.
 * Retorna null se não houver categoria/produto aproveitável (loja segue no seed).
 */
export function mapSupabaseCatalog(
  categoryRows: SupabaseCategoryRow[],
  productRows: SupabaseProductRow[],
): SupabaseCatalog | null {
  const categories: Category[] = [...categoryRows]
    .filter((c) => c && c.id && c.name && c.active !== false)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((c, i) => ({
      id: c.id,
      name: c.name,
      order: c.position ?? i + 1,
      active: true,
    }));
  if (categories.length === 0) return null;

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const extras: Extra[] = [];
  const products: Product[] = [];

  for (const row of productRows) {
    if (!row || !row.id || !row.name || row.is_active === false) continue;
    const category = categoryById.get(row.category_id);
    if (!category) continue;
    const price = toNumber(row.price_medium);
    if (price == null || price < 0) continue;

    const extraIds: string[] = [];
    const large = toNumber(row.price_large);
    if (large != null && large > price) {
      const extra: Extra = {
        id: `sb-grande-${row.id}`,
        name: "Tamanho grande",
        price: round2(large - price),
        active: true,
      };
      extras.push(extra);
      extraIds.push(extra.id);
    }

    const promo = toNumber(row.promo_price);
    const cost = toNumber(row.cost);
    products.push({
      id: row.id,
      name: row.name,
      description: row.description ?? "",
      price: round2(price),
      promoPrice: promo != null && promo > 0 && promo < price ? round2(promo) : null,
      categoryId: category.id,
      image: row.image_url?.trim()
        ? row.image_url
        : fallbackImageForCategory(category.name),
      stock: row.stock ?? DEFAULT_STOCK,
      minStock: row.min_stock ?? 5,
      active: true,
      featured: row.featured ?? products.length < 4,
      extraIds,
      meatPoint: false,
      cost: cost ?? undefined,
      badges: (row.badges ?? []).filter((b): b is ProductBadge =>
        KNOWN_BADGES.includes(b as ProductBadge),
      ),
      kcal: row.kcal ?? undefined,
      prepMinutes: row.prep_minutes ?? undefined,
    });
  }

  if (products.length === 0) return null;
  return { categories, products, extras };
}

type FetchFn = typeof fetch;

async function fetchRows<T>(
  table: string,
  query: string,
  fetchFn: FetchFn,
  signal: AbortSignal,
): Promise<T[]> {
  const res = await fetchFn(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
    },
    signal,
  });
  if (!res.ok) throw new Error(`Supabase ${table}: HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new Error(`Supabase ${table}: resposta inesperada`);
  return data as T[];
}

/**
 * Busca categorias ativas (ordenadas por position) e produtos ativos.
 * Qualquer falha (sem rede, tabela ausente, banco vazio) retorna null e a
 * loja continua com o seed local, sem quebrar.
 */
export async function fetchSupabaseCatalog(
  fetchFn: FetchFn = fetch,
  timeoutMs = 15000,
): Promise<SupabaseCatalog | null> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const [categories, products] = await Promise.all([
      fetchRows<SupabaseCategoryRow>(
        "categories",
        "select=*&active=eq.true&order=position.asc",
        fetchFn,
        controller.signal,
      ),
      fetchRows<SupabaseProductRow>(
        "products",
        "select=*&is_active=eq.true&order=created_at.asc",
        fetchFn,
        controller.signal,
      ),
    ]);
    return mapSupabaseCatalog(categories, products);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------
// Cupons, zonas e configurações do banco (tabelas do adaptacao.sql).
// Só substituem o seed quando existem linhas/dados de verdade; tabela
// vazia ou falha de rede mantém o comportamento local atual.
// ---------------------------------------------------------------------
export interface SupabaseCouponRow {
  id: string; code: string; type?: string | null;
  value?: number | string | null; min_order?: number | string | null;
  expires_at?: string | null; active?: boolean | null;
  usage_limit?: number | null; used_count?: number | null;
}
export interface SupabaseZoneRow {
  id: string; name: string; fee?: number | string | null;
  min_order?: number | string | null; eta?: string | null;
  active?: boolean | null;
}
export interface SupabaseStoreData {
  coupons: Coupon[] | null;
  zones: Zone[] | null;
  settings: Partial<Settings> | null;
}

export function mapSupabaseCoupons(rows: SupabaseCouponRow[]): Coupon[] | null {
  const coupons = rows
    .filter((r) => r && r.id && r.code)
    .map((r) => ({
      id: r.id,
      code: r.code.toUpperCase(),
      type: r.type === "fixed" ? ("fixed" as const) : ("percent" as const),
      value: toNumber(r.value) ?? 0,
      minOrder: toNumber(r.min_order) ?? 0,
      expiresAt: r.expires_at ?? "",
      active: r.active !== false,
      usageLimit: r.usage_limit ?? null,
      usedCount: r.used_count ?? 0,
    }));
  return coupons.length ? coupons : null;
}

export function mapSupabaseZones(rows: SupabaseZoneRow[]): Zone[] | null {
  const zones = rows
    .filter((r) => r && r.id && r.name)
    .map((r) => ({
      id: r.id,
      name: r.name,
      fee: toNumber(r.fee) ?? 0,
      minOrder: toNumber(r.min_order) ?? 0,
      eta: r.eta ?? "40-55 min",
      active: r.active !== false,
    }));
  return zones.length ? zones : null;
}

export async function fetchSupabaseStoreData(
  fetchFn: FetchFn = fetch,
  timeoutMs = 15000,
): Promise<SupabaseStoreData> {
  const empty: SupabaseStoreData = { coupons: null, zones: null, settings: null };
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return empty;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const [coupons, zones, settingsRows] = await Promise.all([
      fetchRows<SupabaseCouponRow>("coupons", "select=*", fetchFn, controller.signal).catch(() => []),
      fetchRows<SupabaseZoneRow>("delivery_zones", "select=*", fetchFn, controller.signal).catch(() => []),
      fetchRows<{ data?: Partial<Settings> | null }>(
        "store_settings", "select=data&id=eq.1", fetchFn, controller.signal,
      ).catch(() => []),
    ]);
    const data = settingsRows[0]?.data;
    return {
      coupons: mapSupabaseCoupons(coupons),
      zones: mapSupabaseZones(zones),
      settings: data && Object.keys(data).length ? data : null,
    };
  } catch {
    return empty;
  } finally {
    clearTimeout(timer);
  }
}
