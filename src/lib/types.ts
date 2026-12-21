export type OrderStatus =
  | "novo"
  | "confirmado"
  | "preparando"
  | "saiu"
  | "entregue"
  | "cancelado";

export interface Category {
  id: string;
  name: string;
  order: number;
  active: boolean;
}

export interface Extra {
  id: string;
  name: string;
  price: number;
  active: boolean;
}

export type ProductBadge = "mais-vendido" | "novo" | "veggie";

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  promoPrice: number | null;
  categoryId: string;
  image: string;
  stock: number;
  minStock: number;
  active: boolean;
  featured: boolean;
  extraIds: string[];
  meatPoint: boolean;
  /** Ficha técnica enxuta: custo unitário para CMV/margem. */
  cost?: number;
  badges?: ProductBadge[];
  offerOfDay?: boolean;
  /** Atributos exibidos no card/detalhe (produto fictício da demo). */
  kcal?: number;
  prepMinutes?: number;
}

export interface Coupon {
  id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  minOrder: number;
  expiresAt: string; // yyyy-mm-dd
  active: boolean;
  usageLimit: number | null;
  usedCount: number;
}

export interface Zone {
  id: string;
  name: string;
  fee: number;
  minOrder: number;
  eta: string;
  active: boolean;
}

export interface OrderItemExtra {
  name: string;
  price: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  unitPrice: number;
  /** Custo unitário no momento do pedido (CMV). */
  cost?: number;
  qty: number;
  extras: OrderItemExtra[];
  point?: string;
  obs?: string;
}

export type OrderChannel = "cardapio" | "whatsapp" | "ifood" | "balcao" | "telefone" | "mesa";

export const CHANNEL_LABEL: Record<OrderChannel, string> = {
  cardapio: "Cardápio online",
  whatsapp: "WhatsApp",
  ifood: "iFood",
  balcao: "Balcão",
  telefone: "Telefone",
  mesa: "Mesa (QR)",
};

export interface OrderOrigin {
  source?: string;
  medium?: string;
  campaign?: string;
  fbclid?: string;
  /** Rótulo amigável derivado: Meta Ads, Instagram, Google, Direto… */
  label: string;
}

export interface Order {
  id: string;
  code: string;
  createdAt: string; // ISO
  customerName: string;
  phone: string;
  mode: "entrega" | "retirada" | "mesa";
  zoneId?: string;
  zoneName?: string;
  address?: string;
  payment: "pix" | "cartao" | "dinheiro";
  changeFor?: number;
  obs?: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  fee: number;
  total: number;
  couponCode?: string;
  status: OrderStatus;
  demo?: boolean;
  channel?: OrderChannel;
  origin?: OrderOrigin;
  tableNumber?: number;
  scheduledFor?: string; // ISO
  acceptedAt?: string; // ISO — base do timer da cozinha (KDS)
  driverId?: string;
  driverName?: string;
  cashbackUsed?: number;
  cashbackEarned?: number;
  pointsEarned?: number;
  cashbackCredited?: boolean;
  rating?: { stars: number; comment?: string; at: string };
  /** Conta do cliente logado que fez o pedido (histórico sem guardar código). */
  customerId?: string;
  addressId?: string;
}

export interface SavedAddress {
  id: string;
  label: string; // Casa, Trabalho…
  cep?: string; // só dígitos
  street: string;
  number: string;
  district: string;
  city?: string;
  uf?: string;
  complement?: string;
  reference?: string;
  zoneId?: string;
  isDefault: boolean;
}

export type AccountProvider = "google" | "google-demo" | "cadastro";

export type VerificationChannel = "email" | "telefone";

export interface CustomerAccount {
  id: string;
  name: string;
  email: string;
  phone: string; // só dígitos, pode nascer vazio no login Google real
  photo?: string;
  provider: AccountProvider;
  googleSub?: string;
  addresses: SavedAddress[];
  favoriteProductIds: string[];
  createdAt: string;
  demo?: boolean;
  /** E-mail confirmado (claim email_verified do Google ou código). */
  emailVerified?: boolean;
  emailVerifiedVia?: "google" | "codigo" | "demo";
  /** Telefone/WhatsApp confirmado por código. */
  phoneVerified?: boolean;
  /** Aceite de termos/LGPD no cadastro. */
  termsAcceptedAt?: string;
  /** Quando o cadastro foi completado (detector de conta completa). */
  registrationCompletedAt?: string;
}

export function formatAddress(a: SavedAddress): string {
  return [
    `${a.street}, ${a.number}`,
    a.district,
    a.city ? `${a.city}${a.uf ? `/${a.uf}` : ""}` : undefined,
    a.complement,
    a.reference ? `Ref.: ${a.reference}` : undefined,
  ]
    .filter(Boolean)
    .join(" — ");
}

export function initialsOf(name: string): string {
  const parts = name.replace(/\(demo\)/gi, "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export type MovementType = "entrada" | "saida" | "ajuste" | "pedido" | "cancelamento";

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  type: MovementType;
  qty: number; // positivo entra, negativo sai (ajuste guarda o saldo resultante em reason)
  reason: string;
  createdAt: string;
}

export interface DayHours {
  day: string; // Dom, Seg, ...
  open: string; // HH:mm
  close: string;
  closed: boolean;
}

export interface MarketingSettings {
  pixelId: string;
  pixelEnabled: boolean;
  gtmId: string;
  gtmEnabled: boolean;
  ga4Id: string;
  ga4Enabled: boolean;
}

export interface LoyaltySettings {
  enabled: boolean;
  mode: "cashback" | "pontos";
  /** % do valor dos itens que volta como saldo. */
  cashbackPercent: number;
  /** Pontos ganhos por real gasto (modo pontos). */
  pointsPerReal: number;
  /** Valor de cada ponto ao usar como desconto, em reais. */
  pointValue: number;
}

export interface Settings {
  storeName: string;
  whatsapp: string;
  pixKey: string;
  address: string;
  manualOpen: "auto" | "open" | "closed";
  hours: DayHours[];
  payments: { pix: boolean; cartao: boolean; dinheiro: boolean };
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  etaDefault: string;
  minOrderDefault: number;
  autoAccept: boolean;
  /** Client ID do Google Identity Services; vazio = login demonstrativo. */
  googleClientId: string;
  marketing: MarketingSettings;
  loyalty: LoyaltySettings;
  offer: { enabled: boolean; title: string; endsAtTime: string };
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  active: boolean;
}

export interface LoyaltyAccount {
  phone: string;
  name: string;
  /** Saldo de cashback em reais. */
  balance: number;
  points: number;
  updatedAt: string;
}

export interface TrackEvent {
  id: string;
  name: string;
  value?: number;
  detail?: string;
  createdAt: string;
  demo?: boolean;
}

export interface AbandonedCart {
  id: string;
  name: string;
  phone: string;
  summary: string;
  total: number;
  originLabel?: string;
  updatedAt: string;
  demo?: boolean;
}

export interface CashMovement {
  id: string;
  type: "sangria" | "suprimento";
  amount: number;
  reason: string;
  at: string;
}

export interface CashSession {
  id: string;
  openedAt: string;
  closedAt?: string;
  openingAmount: number;
  movements: CashMovement[];
  closingNote?: string;
  demo?: boolean;
}

export interface AppState {
  version: number;
  categories: Category[];
  extras: Extra[];
  products: Product[];
  coupons: Coupon[];
  zones: Zone[];
  orders: Order[];
  movements: StockMovement[];
  settings: Settings;
  drivers: Driver[];
  loyalty: LoyaltyAccount[];
  events: TrackEvent[];
  abandonedCarts: AbandonedCart[];
  cashSessions: CashSession[];
  accounts: CustomerAccount[];
  sessionCustomerId: string | null;
  /** Base demonstrativa do funil (rotulada na UI), somada aos eventos reais da sessão. */
  funnelSeed: { visits: number; carts: number; checkouts: number; purchases: number };
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  novo: "Novo",
  confirmado: "Confirmado",
  preparando: "Preparando",
  saiu: "Saiu para entrega / pronto",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

export const STATUS_FLOW: OrderStatus[] = [
  "novo",
  "confirmado",
  "preparando",
  "saiu",
  "entregue",
];

export const money = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

export function productPrice(p: Product): number {
  return p.promoPrice != null && p.promoPrice > 0 && p.promoPrice < p.price
    ? p.promoPrice
    : p.price;
}

/** Loja aberta? Chave manual vence; senão compara com o horário do dia. */
export function isStoreOpen(settings: Settings, now = new Date()): boolean {
  if (settings.manualOpen === "open") return true;
  if (settings.manualOpen === "closed") return false;
  const today = settings.hours[now.getDay()];
  if (!today || today.closed) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  const [oh, om] = today.open.split(":").map(Number);
  const [ch, cm] = today.close.split(":").map(Number);
  const open = oh * 60 + om;
  let close = ch * 60 + cm;
  if (close <= open) close += 24 * 60; // fecha depois da meia-noite
  return cur >= open && cur < close;
}

export function todayHoursLabel(settings: Settings, now = new Date()): string {
  const today = settings.hours[now.getDay()];
  if (!today || today.closed) return "Fechado hoje";
  return `Hoje: ${today.open} às ${today.close}`;
}

export const BADGE_LABEL: Record<ProductBadge, string> = {
  "mais-vendido": "Mais vendido",
  novo: "Novo",
  veggie: "Veggie",
};

export function productMargin(p: Product): number | null {
  const price = productPrice(p);
  if (!p.cost || price <= 0) return null;
  return ((price - p.cost) / price) * 100;
}

export function orderCost(order: Order): number {
  return order.items.reduce((s, i) => s + (i.cost ?? 0) * i.qty, 0);
}
