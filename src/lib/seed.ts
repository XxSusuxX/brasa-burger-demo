import type { AppState, Order, OrderItem } from "./types";

const img = (id: string) =>
  `https://images.unsplash.com/${id}?q=80&w=900&auto=format&fit=crop`;

function at(daysAgo: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function futureDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const item = (
  productId: string,
  name: string,
  unitPrice: number,
  qty: number,
  extras: { name: string; price: number }[] = [],
): OrderItem => ({ productId, name, unitPrice, qty, extras });

function order(partial: Partial<Order> & Pick<Order, "code" | "createdAt" | "items" | "status">): Order {
  const subtotal = partial.items.reduce(
    (s, i) => s + (i.unitPrice + i.extras.reduce((a, e) => a + e.price, 0)) * i.qty,
    0,
  );
  const discount = partial.discount ?? 0;
  const fee = partial.mode === "retirada" ? 0 : partial.fee ?? 5;
  return {
    id: "seed-" + partial.code,
    customerName: "Cliente demo",
    phone: "44999990000",
    mode: "entrega",
    zoneName: "Centro e bairros próximos",
    address: "Rua Exemplo, 123 — Centro (demo)",
    payment: "pix",
    demo: true,
    channel: "cardapio",
    origin: { label: "Direto" },
    ...partial,
    subtotal,
    discount,
    fee,
    total: subtotal - discount + fee,
  };
}

/**
 * Seed da demonstração. Empresa e pessoas fictícias.
 * Gerado no primeiro acesso (e ao restaurar), com datas relativas a "hoje"
 * para o dashboard nascer vivo em qualquer dia.
 */
export function buildSeed(): AppState {
  const categories = [
    { id: "cat-burgers", name: "Burgers", order: 1, active: true },
    { id: "cat-combos", name: "Combos", order: 2, active: true },
    { id: "cat-acomp", name: "Acompanhamentos", order: 3, active: true },
    { id: "cat-bebidas", name: "Bebidas", order: 4, active: true },
    { id: "cat-sobremesas", name: "Sobremesas", order: 5, active: true },
  ];

  const extras = [
    { id: "ex-bacon", name: "Bacon extra", price: 6, active: true },
    { id: "ex-cheddar", name: "Cheddar extra", price: 5, active: true },
    { id: "ex-ovo", name: "Ovo frito", price: 4, active: true },
    { id: "ex-blend", name: "Blend extra 90g", price: 12, active: true },
    { id: "ex-molho", name: "Molho da casa extra", price: 3, active: true },
    { id: "ex-cebola", name: "Cebola caramelizada", price: 4, active: true },
  ];
  const burgerExtras = extras.map((e) => e.id);

  const products = [
    { id: "p-classico", name: "Brasa Clássico", description: "Blend 160g na brasa, queijo prato, alface, tomate e maionese da casa no brioche.", price: 26.9, promoPrice: null, categoryId: "cat-burgers", image: img("photo-1568901346375-23c9450c58cd"), stock: 28, minStock: 8, active: true, featured: true, extraIds: burgerExtras, meatPoint: true },
    { id: "p-smash", name: "Smash Duplo", description: "Dois smash de 90g, cheddar cremoso, picles e molho especial.", price: 32.9, promoPrice: 29.9, categoryId: "cat-burgers", image: img("photo-1553979459-d2229ba7433b"), stock: 24, minStock: 8, active: true, featured: true, extraIds: burgerExtras, meatPoint: false },
    { id: "p-bacon", name: "Bacon da Casa", description: "Blend 160g, bacon crocante, cheddar, cebola caramelizada e barbecue artesanal.", price: 34.9, promoPrice: null, categoryId: "cat-burgers", image: img("photo-1550547660-d9450f859349"), stock: 18, minStock: 6, active: true, featured: false, extraIds: burgerExtras, meatPoint: true },
    { id: "p-frango", name: "Frango Crocante", description: "Filé de frango empanado, queijo, alface e maionese de ervas no brioche.", price: 27.9, promoPrice: null, categoryId: "cat-burgers", image: img("photo-1606755962773-d324e0a13086"), stock: 5, minStock: 8, active: true, featured: false, extraIds: ["ex-cheddar", "ex-bacon", "ex-molho"], meatPoint: false },
    { id: "p-veggie", name: "Veggie da Brasa", description: "Burger de grão-de-bico e cogumelos, queijo, rúcula e maionese de ervas.", price: 25.9, promoPrice: null, categoryId: "cat-burgers", image: img("photo-1520072959219-c595dc870360"), stock: 0, minStock: 6, active: true, featured: false, extraIds: ["ex-cheddar", "ex-cebola", "ex-molho"], meatPoint: false },
    { id: "p-costela", name: "Costela Defumada", description: "Blend com costela defumada desfiada, queijo coalho e vinagrete da casa.", price: 38.9, promoPrice: null, categoryId: "cat-burgers", image: img("photo-1551782450-a2132b4ba21d"), stock: 12, minStock: 5, active: true, featured: true, extraIds: burgerExtras, meatPoint: true },
    { id: "p-combo-brasa", name: "Combo Brasa", description: "Brasa Clássico + fritas rústicas + refrigerante lata.", price: 39.9, promoPrice: null, categoryId: "cat-combos", image: img("photo-1571091718767-18b5b1457add"), stock: 20, minStock: 6, active: true, featured: true, extraIds: ["ex-bacon", "ex-cheddar", "ex-molho"], meatPoint: true },
    { id: "p-combo-casal", name: "Combo Casal", description: "2 Smash Duplo + fritas grande + 2 refrigerantes.", price: 69.9, promoPrice: 64.9, categoryId: "cat-combos", image: img("photo-1550547660-d9450f859349"), stock: 10, minStock: 4, active: true, featured: false, extraIds: ["ex-bacon", "ex-cheddar", "ex-molho"], meatPoint: false },
    { id: "p-fritas", name: "Fritas Rústicas", description: "Batata rústica com páprica defumada e maionese da casa.", price: 16.9, promoPrice: null, categoryId: "cat-acomp", image: img("photo-1573080496219-bb080dd4f877"), stock: 40, minStock: 10, active: true, featured: false, extraIds: ["ex-cheddar", "ex-molho"], meatPoint: false },
    { id: "p-aneis", name: "Anéis de Cebola", description: "Crocantes, com molho barbecue artesanal.", price: 15.9, promoPrice: null, categoryId: "cat-acomp", image: img("photo-1639024471283-03518883512d"), stock: 4, minStock: 8, active: true, featured: false, extraIds: ["ex-molho"], meatPoint: false },
    { id: "p-nuggets", name: "Nuggets da Casa (8 un.)", description: "Frango temperado e empanado na casa, com molho à escolha.", price: 19.9, promoPrice: null, categoryId: "cat-acomp", image: img("photo-1585325701956-60dd9c8553bc"), stock: 22, minStock: 8, active: true, featured: false, extraIds: ["ex-molho"], meatPoint: false },
    { id: "p-shake", name: "Milkshake de Chocolate", description: "Cremoso, feito na hora, 400ml.", price: 18.9, promoPrice: null, categoryId: "cat-bebidas", image: img("photo-1572490122747-3968b75cc699"), stock: 15, minStock: 6, active: true, featured: false, extraIds: [], meatPoint: false },
    { id: "p-suco", name: "Suco Natural de Laranja", description: "Feito na hora, 400ml, sem açúcar adicionado.", price: 12.9, promoPrice: null, categoryId: "cat-bebidas", image: img("photo-1600271886742-f049cd451bba"), stock: 18, minStock: 6, active: true, featured: false, extraIds: [], meatPoint: false },
    { id: "p-refri", name: "Refrigerante Lata", description: "Coca-Cola, Guaraná ou Sprite, 350ml gelado. Informe o sabor na observação.", price: 6.9, promoPrice: null, categoryId: "cat-bebidas", image: img("photo-1554866585-cd94860890b7"), stock: 60, minStock: 15, active: true, featured: false, extraIds: [], meatPoint: false },
    { id: "p-brownie", name: "Brownie com Sorvete", description: "Brownie de chocolate meio amargo quentinho com bola de sorvete de creme.", price: 16.9, promoPrice: 13.9, categoryId: "cat-sobremesas", image: img("photo-1606313564200-e75d5e30476c"), stock: 14, minStock: 5, active: true, featured: false, extraIds: [], meatPoint: false },
  ];

  // Ficha técnica (custo p/ CMV), selos e oferta do dia
  const costs: Record<string, number> = {
    "p-classico": 11.5, "p-smash": 13.9, "p-bacon": 15.2, "p-frango": 10.8,
    "p-veggie": 9.4, "p-costela": 19.5, "p-combo-brasa": 16.9, "p-combo-casal": 31.5,
    "p-fritas": 5.2, "p-aneis": 5.8, "p-nuggets": 8.9, "p-shake": 7.6,
    "p-suco": 4.9, "p-refri": 2.8, "p-brownie": 8.9,
  };
  const badges: Record<string, ("mais-vendido" | "novo" | "veggie")[]> = {
    "p-classico": ["mais-vendido"], "p-smash": ["mais-vendido"], "p-costela": ["novo"],
    "p-veggie": ["veggie"], "p-brownie": ["novo"],
  };
  const nutrition: Record<string, [number, number]> = {
    "p-classico": [720, 20], "p-smash": [810, 18], "p-bacon": [860, 22],
    "p-frango": [640, 20], "p-veggie": [520, 18], "p-costela": [910, 25],
    "p-combo-brasa": [1080, 25], "p-combo-casal": [1740, 30], "p-fritas": [420, 12],
    "p-aneis": [380, 12], "p-nuggets": [460, 14], "p-shake": [540, 8],
    "p-suco": [160, 5], "p-refri": [150, 2], "p-brownie": [480, 10],
  };
  for (const prod of products as any[]) {
    prod.cost = costs[prod.id] ?? Math.round(prod.price * 0.45 * 100) / 100;
    prod.badges = badges[prod.id] ?? [];
    prod.offerOfDay = prod.id === "p-smash" || prod.id === "p-brownie";
    prod.kcal = nutrition[prod.id]?.[0];
    prod.prepMinutes = nutrition[prod.id]?.[1];
  }

  const zones = [
    { id: "z-centro", name: "Centro e bairros próximos", fee: 5, minOrder: 20, eta: "35–50 min", active: true },
    { id: "z-norte", name: "Zona Norte (Jardins e região)", fee: 7, minOrder: 25, eta: "45–60 min", active: true },
    { id: "z-afastados", name: "Bairros afastados e saída para a PR-082", fee: 10, minOrder: 35, eta: "55–75 min", active: true },
  ];

  const coupons = [
    { id: "cp-brasa10", code: "BRASA10", type: "percent" as const, value: 10, minOrder: 30, expiresAt: futureDate(60), active: true, usageLimit: null, usedCount: 3 },
    { id: "cp-primeiro", code: "PRIMEIROPEDIDO", type: "fixed" as const, value: 8, minOrder: 40, expiresAt: futureDate(90), active: true, usageLimit: 100, usedCount: 1 },
  ];

  const orders: Order[] = [
    order({ code: "BB-DEMO01", channel: "cardapio", origin: { source: "meta", medium: "cpc", campaign: "combo-fim-de-semana", label: "Meta Ads" }, acceptedAt: at(0, 19, 13), createdAt: at(0, 19, 12), status: "novo", customerName: "Mariana (demo)", phone: "44999990001", customerId: "acc-mariana", payment: "pix", items: [item("p-combo-brasa", "Combo Brasa", 39.9, 1), item("p-shake", "Milkshake de Chocolate", 18.9, 1)] }),
    order({ code: "BB-DEMO02", channel: "cardapio", origin: { source: "instagram", medium: "social", label: "Instagram" }, acceptedAt: at(0, 18, 42), createdAt: at(0, 18, 40), status: "preparando", customerName: "Carlos (demo)", phone: "44999990002", payment: "cartao", items: [item("p-smash", "Smash Duplo", 29.9, 2, [{ name: "Bacon extra", price: 6 }]), item("p-refri", "Refrigerante Lata", 6.9, 2)] }),
    order({ code: "BB-DEMO03", channel: "balcao", origin: { label: "Balcão" }, rating: { stars: 5, comment: "Atendimento rápido! (demo)", at: at(0, 13, 0) }, cashbackEarned: 2.19, cashbackCredited: true, createdAt: at(0, 12, 5), status: "entregue", customerName: "Juliana (demo)", phone: "44999990003", mode: "retirada", payment: "dinheiro", changeFor: 50, items: [item("p-classico", "Brasa Clássico", 26.9, 1), item("p-fritas", "Fritas Rústicas", 16.9, 1)] }),
    order({ code: "BB-DEMO04", channel: "cardapio", origin: { source: "meta", medium: "cpc", campaign: "combo-casal", label: "Meta Ads" }, driverId: "drv-1", driverName: "Lucas (demo)", rating: { stars: 5, at: at(1, 21, 30) }, cashbackEarned: 2.92, cashbackCredited: true, createdAt: at(1, 20, 18), status: "entregue", customerName: "Rafael (demo)", phone: "44999990004", payment: "pix", couponCode: "BRASA10", discount: 6.49, items: [item("p-combo-casal", "Combo Casal", 64.9, 1)] }),
    order({ code: "BB-DEMO05", createdAt: at(1, 19, 2), status: "cancelado", customerName: "Beatriz (demo)", phone: "44999990005", payment: "pix", obs: "Cancelado a pedido do cliente (demo).", items: [item("p-bacon", "Bacon da Casa", 34.9, 1)] }),
    order({ code: "BB-DEMO06", channel: "whatsapp", origin: { source: "whatsapp", label: "WhatsApp" }, driverId: "drv-2", driverName: "Paulo (demo)", cashbackUsed: 3, cashbackEarned: 3.39, cashbackCredited: true, rating: { stars: 4, comment: "Muito bom, só demorou um pouco. (demo)", at: at(2, 22, 40) }, createdAt: at(2, 21, 30), status: "entregue", customerName: "Mariana (demo)", phone: "44999990001", customerId: "acc-mariana", payment: "cartao", items: [item("p-costela", "Costela Defumada", 38.9, 1), item("p-aneis", "Anéis de Cebola", 15.9, 1), item("p-suco", "Suco Natural de Laranja", 12.9, 2)] }),
    order({ code: "BB-DEMO07", channel: "ifood", origin: { source: "ifood", label: "iFood" }, driverId: "drv-1", driverName: "Lucas (demo)", createdAt: at(3, 19, 45), status: "entregue", customerName: "Diego (demo)", phone: "44999990006", payment: "pix", items: [item("p-combo-brasa", "Combo Brasa", 39.9, 2)] }),
    order({ code: "BB-DEMO08", channel: "telefone", origin: { label: "Telefone" }, createdAt: at(4, 20, 10), status: "entregue", customerName: "Fernanda (demo)", phone: "44999990007", mode: "retirada", payment: "pix", items: [item("p-frango", "Frango Crocante", 27.9, 1), item("p-nuggets", "Nuggets da Casa (8 un.)", 19.9, 1)] }),
    order({ code: "BB-DEMO09", channel: "cardapio", origin: { source: "google", medium: "cpc", campaign: "hamburgueria-douradina", label: "Google" }, driverId: "drv-2", driverName: "Paulo (demo)", createdAt: at(5, 18, 55), status: "entregue", customerName: "Carlos (demo)", phone: "44999990002", payment: "dinheiro", changeFor: 100, fee: 7, zoneName: "Zona Norte (Jardins e região)", items: [item("p-smash", "Smash Duplo", 29.9, 1), item("p-fritas", "Fritas Rústicas", 16.9, 1), item("p-refri", "Refrigerante Lata", 6.9, 1)] }),
    order({ code: "BB-DEMO10", channel: "cardapio", origin: { source: "meta", medium: "cpc", campaign: "primeiro-pedido", label: "Meta Ads" }, driverId: "drv-1", driverName: "Lucas (demo)", createdAt: at(6, 20, 40), status: "entregue", customerName: "Juliana (demo)", phone: "44999990003", payment: "pix", couponCode: "PRIMEIROPEDIDO", discount: 8, items: [item("p-combo-casal", "Combo Casal", 64.9, 1), item("p-shake", "Milkshake de Chocolate", 18.9, 2)] }),
    order({ code: "BB-DEMO11", channel: "mesa", origin: { label: "Mesa (QR)" }, mode: "mesa", tableNumber: 7, fee: 0, createdAt: at(0, 19, 32), status: "preparando", acceptedAt: at(0, 19, 33), customerName: "Mesa 7 (demo)", phone: "44999990010", payment: "cartao", items: [item("p-bacon", "Bacon da Casa", 34.9, 2), item("p-refri", "Refrigerante Lata", 6.9, 2)] }),
    order({ code: "BB-DEMO12", channel: "cardapio", origin: { source: "instagram", medium: "social", campaign: "stories-sexta", label: "Instagram" }, createdAt: at(0, 17, 5), status: "confirmado", scheduledFor: at(0, 21, 0), customerName: "Thiago (demo)", phone: "44999990011", payment: "pix", obs: "Pedido agendado (demo).", items: [item("p-combo-brasa", "Combo Brasa", 39.9, 1), item("p-brownie", "Brownie com Sorvete", 13.9, 1)] }),
  ];
  // Custo dos itens (CMV) nos pedidos de exemplo
  for (const o of orders) for (const i of o.items) i.cost = costs[i.productId] ?? 0;

  const movements = [
    { id: "mv-1", productId: "p-classico", productName: "Brasa Clássico", type: "entrada" as const, qty: 30, reason: "Produção do dia (demo)", createdAt: at(1, 16, 0) },
    { id: "mv-2", productId: "p-veggie", productName: "Veggie da Brasa", type: "saida" as const, qty: -6, reason: "Vendas do fim de semana (demo)", createdAt: at(2, 23, 0) },
    { id: "mv-3", productId: "p-refri", productName: "Refrigerante Lata", type: "entrada" as const, qty: 48, reason: "Compra de fornecedor (demo)", createdAt: at(3, 10, 0) },
  ];

  return {
    version: 4,
    categories,
    extras,
    products,
    coupons,
    zones,
    orders,
    movements,
    drivers: [
      { id: "drv-1", name: "Lucas (demo)", phone: "44999990021", vehicle: "Moto CG 160", active: true },
      { id: "drv-2", name: "Paulo (demo)", phone: "44999990022", vehicle: "Moto Biz 125", active: true },
    ],
    loyalty: [
      { phone: "44999990001", name: "Mariana (demo)", balance: 6.4, points: 128, updatedAt: at(2, 21, 40) },
      { phone: "44999990003", name: "Juliana (demo)", balance: 2.19, points: 44, updatedAt: at(0, 12, 30) },
      { phone: "44999990002", name: "Carlos (demo)", balance: 4.1, points: 82, updatedAt: at(5, 19, 30) },
    ],
    events: [
      { id: "ev-seed-1", name: "PageView", detail: "Visita de exemplo (demo)", createdAt: at(0, 19, 10), demo: true },
      { id: "ev-seed-2", name: "AddToCart", value: 39.9, detail: "Combo Brasa (demo)", createdAt: at(0, 19, 11), demo: true },
      { id: "ev-seed-3", name: "Purchase", value: 63.8, detail: "Pedido BB-DEMO01 (demo)", createdAt: at(0, 19, 12), demo: true },
    ],
    abandonedCarts: [
      { id: "ab-1", name: "Renata (demo)", phone: "44999990031", summary: "1× Smash Duplo, 1× Refrigerante Lata", total: 36.8, originLabel: "Meta Ads", updatedAt: at(0, 18, 22), demo: true },
      { id: "ab-2", name: "Felipe (demo)", phone: "44999990032", summary: "2× Brasa Clássico", total: 53.8, originLabel: "Instagram", updatedAt: at(1, 20, 5), demo: true },
    ],
    cashSessions: [
      {
        id: "cx-1",
        openedAt: at(0, 17, 45),
        openingAmount: 150,
        movements: [
          { id: "cxm-1", type: "suprimento", amount: 50, reason: "Troco extra (demo)", at: at(0, 18, 30) },
          { id: "cxm-2", type: "sangria", amount: 100, reason: "Depósito parcial (demo)", at: at(0, 19, 0) },
        ],
        demo: true,
      },
    ],
    accounts: [
      {
        id: "acc-mariana", name: "Mariana (demo)", email: "mariana@exemplo.com",
        phone: "44999990001", provider: "google-demo" as const, demo: true, emailVerified: true, emailVerifiedVia: "demo" as const, phoneVerified: true, termsAcceptedAt: at(30, 19, 0), registrationCompletedAt: at(30, 19, 0),
        createdAt: at(30, 19, 0), favoriteProductIds: ["p-combo-brasa", "p-shake"],
        addresses: [
          { id: "addr-mariana-casa", label: "Casa", cep: "87485000", street: "Rua Exemplo", number: "123", district: "Centro", city: "Douradina", uf: "PR", complement: "Casa 2", reference: "Portão laranja (demo)", zoneId: "z-centro", isDefault: true },
          { id: "addr-mariana-trabalho", label: "Trabalho", cep: "87485000", street: "Av. Principal", number: "890", district: "Jardim Norte", city: "Douradina", uf: "PR", complement: "Sala 4", zoneId: "z-norte", isDefault: false },
        ],
      },
      {
        id: "acc-carlos", name: "Carlos (demo)", email: "carlos@exemplo.com",
        phone: "44999990002", provider: "google-demo" as const, demo: true, emailVerified: true, emailVerifiedVia: "demo" as const, phoneVerified: true, termsAcceptedAt: at(30, 19, 0), registrationCompletedAt: at(30, 19, 0),
        createdAt: at(45, 20, 0), favoriteProductIds: ["p-smash"],
        addresses: [
          { id: "addr-carlos-casa", label: "Casa", cep: "87485000", street: "Rua das Flores", number: "45", district: "Jardim Norte", city: "Douradina", uf: "PR", reference: "Perto da praça (demo)", zoneId: "z-norte", isDefault: true },
        ],
      },
      {
        id: "acc-juliana", name: "Juliana (demo)", email: "juliana@exemplo.com",
        phone: "44999990003", provider: "google-demo" as const, demo: true, emailVerified: true, emailVerifiedVia: "demo" as const, phoneVerified: true, termsAcceptedAt: at(30, 19, 0), registrationCompletedAt: at(30, 19, 0),
        createdAt: at(20, 12, 0), favoriteProductIds: ["p-classico", "p-brownie"],
        addresses: [
          { id: "addr-juliana-casa", label: "Casa", cep: "87485000", street: "Rua do Comércio", number: "210", district: "Centro", city: "Douradina", uf: "PR", zoneId: "z-centro", isDefault: true },
        ],
      },
    ],
    sessionCustomerId: null,
    funnelSeed: { visits: 412, carts: 168, checkouts: 121, purchases: 96 },
    settings: {
      storeName: "Brasa Burger",
      whatsapp: "5544999999999",
      pixKey: "demo@brasaburger.exemplo",
      address: "Douradina/PR (endereço fictício da demonstração)",
      manualOpen: "auto",
      hours: [
        { day: "Dom", open: "18:00", close: "23:30", closed: false },
        { day: "Seg", open: "18:30", close: "23:00", closed: true },
        { day: "Ter", open: "18:30", close: "23:00", closed: true },
        { day: "Qua", open: "18:30", close: "23:00", closed: false },
        { day: "Qui", open: "18:30", close: "23:00", closed: false },
        { day: "Sex", open: "18:30", close: "23:30", closed: false },
        { day: "Sáb", open: "18:00", close: "23:30", closed: false },
      ],
      payments: { pix: true, cartao: true, dinheiro: true },
      deliveryEnabled: true,
      pickupEnabled: true,
      etaDefault: "35–50 min",
      minOrderDefault: 20,
      autoAccept: false,
      googleClientId: "",
      marketing: { pixelId: "", pixelEnabled: false, gtmId: "", gtmEnabled: false, ga4Id: "", ga4Enabled: false },
      loyalty: { enabled: true, mode: "cashback", cashbackPercent: 5, pointsPerReal: 1, pointValue: 0.1 },
      offer: { enabled: true, title: "Oferta do dia", endsAtTime: "23:30" },
    },
  };
}
