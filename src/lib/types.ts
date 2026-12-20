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
  qty: number;
  extras: OrderItemExtra[];
  point?: string;
  obs?: string;
}

export interface Order {
  id: string;
  code: string;
  createdAt: string; // ISO
  customerName: string;
  phone: string;
  mode: "entrega" | "retirada";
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
