"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import type { Order, Product } from "@/lib/types";
import {
  BADGE_LABEL,
  STATUS_FLOW,
  STATUS_LABEL,
  isStoreOpen,
  money,
  productPrice,
  todayHoursLabel,
  uid,
} from "@/lib/types";
import { EmptyState, Field, Modal, btnGhost, btnPrimary, inputCls } from "./ui";
import { captureOrigin } from "@/lib/tracking";
import type { OrderOrigin } from "@/lib/types";

interface CartLine {
  key: string;
  productId: string;
  qty: number;
  extraIds: string[];
  point?: string;
  obs?: string;
}

const POINTS = ["Mal passado", "Ao ponto", "Bem passado"];

export default function Storefront({
  onGoAdmin,
  toast,
}: {
  onGoAdmin: () => void;
  toast: (msg: string) => void;
}) {
  const { state, placeOrder, track } = useStore();
  const { settings } = state;
  const open = isStoreOpen(settings);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("todas");
  const [detail, setDetail] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [confirmed, setConfirmed] = useState<Order | null>(null);
  const [restoredCart, setRestoredCart] = useState(false);
  const [mesa, setMesa] = useState<number | null>(null);
  const [origin, setOrigin] = useState<OrderOrigin>({ label: "Direto" });
  const [repeatPhone, setRepeatPhone] = useState("");
  const [nowTick, setNowTick] = useState(() => Date.now());
  const pageViewSent = useRef(false);

  // Origem da visita (UTM/fbclid), modo mesa (?mesa=N), carrinho salvo e PageView
  useEffect(() => {
    setOrigin(captureOrigin());
    const params = new URLSearchParams(window.location.search);
    const mesaParam = Number(params.get("mesa"));
    if (mesaParam > 0) setMesa(mesaParam);
    try {
      const savedCart = window.localStorage.getItem("brasa-burger-cart-v2");
      if (savedCart) {
        const parsed = JSON.parse(savedCart) as CartLine[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCart(parsed);
          setRestoredCart(true);
        }
      }
      const savedPhone = window.localStorage.getItem("brasa-burger-phone");
      if (savedPhone) setRepeatPhone(savedPhone);
    } catch { /* ignore */ }
    if (!pageViewSent.current) {
      pageViewSent.current = true;
      track("PageView", { detail: mesaParam > 0 ? `Mesa ${mesaParam}` : "Cardápio online" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("brasa-burger-cart-v2", JSON.stringify(cart));
    } catch { /* ignore */ }
  }, [cart]);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const categories = useMemo(
    () => state.categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
    [state.categories],
  );
  const activeProducts = useMemo(
    () => state.products.filter((p) => p.active),
    [state.products],
  );
  const visible = activeProducts.filter((p) => {
    const byCat = category === "todas" || p.categoryId === category;
    const q = search.trim().toLowerCase();
    const bySearch =
      !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    return byCat && bySearch;
  });
  const featured = activeProducts.filter((p) => p.featured);

  const cartQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) map.set(line.productId, (map.get(line.productId) ?? 0) + line.qty);
    return map;
  }, [cart]);

  const lineUnit = (line: CartLine): number => {
    const product = state.products.find((p) => p.id === line.productId);
    if (!product) return 0;
    const extras = line.extraIds.reduce(
      (s, id) => s + (state.extras.find((e) => e.id === id)?.price ?? 0),
      0,
    );
    return productPrice(product) + extras;
  };
  const cartCount = cart.reduce((s, l) => s + l.qty, 0);
  const subtotal = cart.reduce((s, l) => s + lineUnit(l) * l.qty, 0);

  function addToCart(line: Omit<CartLine, "key">) {
    const product = state.products.find((p) => p.id === line.productId);
    if (!product) return;
    const already = cartQtyByProduct.get(line.productId) ?? 0;
    if (already + line.qty > product.stock) {
      toast(`Só restam ${product.stock} un. de ${product.name}`);
      return;
    }
    setCart((prev) => [...prev, { ...line, key: uid() }]);
    setRestoredCart(false);
    track("AddToCart", {
      value: Math.round(productPrice(product) * line.qty * 100) / 100,
      content_name: product.name,
      content_ids: [product.id],
      num_items: line.qty,
      detail: `${line.qty}× ${product.name}`,
    });
    toast(`${product.name} adicionado ao pedido`);
  }

  function openDetail(product: Product) {
    setDetail(product);
    track("ViewContent", {
      value: productPrice(product),
      content_name: product.name,
      content_ids: [product.id],
      detail: product.name,
    });
  }

  function openCart() {
    setCartOpen(true);
    setRestoredCart(false);
    track("InitiateCheckout", {
      value: Math.round(subtotal * 100) / 100,
      num_items: cartCount,
      detail: `${cartCount} ${cartCount === 1 ? "item" : "itens"} no carrinho`,
    });
  }

  function repeatLastOrder() {
    const phone = repeatPhone.replace(/\D/g, "");
    if (phone.length < 10) return toast("Informe seu telefone com DDD para repetir o pedido");
    try { window.localStorage.setItem("brasa-burger-phone", repeatPhone); } catch { /* ignore */ }
    const last = state.orders.find(
      (o) => o.phone.replace(/\D/g, "") === phone && o.status !== "cancelado",
    );
    if (!last) return toast("Não achei pedido anterior com esse telefone (dica da demo: 44999990001)");
    const lines: CartLine[] = [];
    let skipped = 0;
    for (const item of last.items) {
      const product = state.products.find((x) => x.id === item.productId);
      if (!product || !product.active || product.stock <= 0) { skipped += 1; continue; }
      const extraIds = item.extras
        .map((e) => state.extras.find((x) => x.name === e.name)?.id)
        .filter(Boolean) as string[];
      lines.push({
        key: uid(),
        productId: product.id,
        qty: Math.min(item.qty, product.stock),
        extraIds,
        point: item.point,
        obs: item.obs,
      });
    }
    if (lines.length === 0) return toast("Os itens do último pedido estão esgotados agora");
    setCart(lines);
    toast(
      skipped > 0
        ? `Pedido repetido sem ${skipped} item(ns) esgotado(s) — confira e finalize`
        : "Seu último pedido voltou para o carrinho 🎉",
    );
    openCart();
  }

  const offerProducts = activeProducts.filter((p) => p.offerOfDay && p.stock > 0);
  const offerEnds = (() => {
    const [h, m] = settings.offer.endsAtTime.split(":").map(Number);
    const end = new Date();
    end.setHours(h || 23, m || 59, 0, 0);
    return end.getTime();
  })();
  const offerMsLeft = offerEnds - nowTick;
  const offerCountdown =
    offerMsLeft > 0
      ? `${Math.floor(offerMsLeft / 3600000)}h ${String(Math.floor((offerMsLeft % 3600000) / 60000)).padStart(2, "0")}min`
      : null;

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-brasa/20 blur-3xl" />
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 pb-10 pt-10 sm:px-6 lg:grid-cols-2 lg:pt-16">
          <div>
            <span className="inline-block rounded-full border border-brasa/50 px-3.5 py-1.5 text-xs font-extrabold tracking-widest text-brasa2">
              DELIVERY EM DOURADINA/PR E REGIÃO
            </span>
            <h1 className="mt-4 text-4xl font-black leading-[1.05] sm:text-5xl">
              Burger artesanal, pedido pronto em{" "}
              <span className="text-brasa">1 minuto</span>.
            </h1>
            <p className="mt-4 max-w-lg text-lg text-sand">
              Sem baixar aplicativo e sem cadastro. Monte o pedido no cardápio,
              veja o total na hora, acompanhe o status e receba em casa — ou
              retire no balcão.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#cardapio" className={btnPrimary}>
                Ver cardápio e pedir
              </a>
              <a href="#acompanhar" className={btnGhost}>
                Acompanhar pedido
              </a>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-sand">
              <span>
                <strong className={open ? "text-emerald-400" : "text-red-400"}>
                  {open ? "● Aberto agora" : "● Fechado agora"}
                </strong>{" "}
                · {todayHoursLabel(settings)}
              </span>
              <span>Entrega {settings.etaDefault}</span>
              <span>Pix, cartão e dinheiro</span>
            </div>
            {mesa != null && (
              <p className="mt-5 inline-block rounded-full bg-emerald-500/15 px-4 py-2 font-extrabold text-emerald-400">
                🪑 Você está na Mesa {mesa} — peça pelo cardápio, sem taxa de entrega
              </p>
            )}
            <p className="mt-5 max-w-lg rounded-xl border border-dashed border-brasa2/40 bg-panel px-4 py-3 text-sm text-brasa2">
              Projeto demonstrativo — empresa fictícia criada por Gabriel
              Suenaga para portfólio. Explore a loja e a{" "}
              <button onClick={onGoAdmin} className="font-extrabold underline">
                área do lojista
              </button>
              ; seus dados ficam só no seu navegador.
            </p>
          </div>
          <div className="overflow-hidden rounded-3xl border border-cream/10 shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=1400&auto=format&fit=crop"
              alt="Burger artesanal com queijo derretido"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {restoredCart && cart.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/50 bg-amber-500/10 px-5 py-4">
            <p className="font-bold text-amber-200">
              🛒 Você deixou itens no carrinho ({cartCount} {cartCount === 1 ? "item" : "itens"} · {money(subtotal)}). Quer continuar de onde parou?
            </p>
            <div className="flex gap-2">
              <button onClick={openCart} className={btnPrimary}>Continuar pedido</button>
              <button
                onClick={() => { setCart([]); setRestoredCart(false); toast("Carrinho limpo"); }}
                className={btnGhost}
              >
                Limpar
              </button>
            </div>
          </div>
        </section>
      )}

      {settings.offer.enabled && offerProducts.length > 0 && offerCountdown && (
        <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <div className="rounded-3xl border border-brasa/40 bg-gradient-to-r from-brasa/20 via-panel to-panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-black">🔥 {settings.offer.title}</h2>
              <span className="rounded-full bg-brasa px-3.5 py-1.5 text-sm font-extrabold text-[#1c1005]">
                Termina em {offerCountdown}
              </span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {offerProducts.slice(0, 2).map((p) => (
                <button
                  key={p.id}
                  onClick={() => openDetail(p)}
                  className="flex items-center gap-3 rounded-2xl bg-coal/70 p-3 text-left transition hover:border hover:border-brasa"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image} alt={p.name} loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                  <span className="min-w-0">
                    <strong className="block truncate">{p.name}</strong>
                    <span className="text-sm text-sand line-through">{money(p.price)}</span>{" "}
                    <strong className="text-brasa2">{money(productPrice(p))}</strong>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <div className="flex flex-col gap-3 rounded-2xl border border-cream/10 bg-panel p-5 sm:flex-row sm:items-center">
          <div className="flex-1">
            <h2 className="font-extrabold">🔁 Pediu antes? Repete em 1 toque</h2>
            <p className="text-sm text-sand">
              Informe seu telefone e a gente monta o carrinho igual ao seu último pedido
              {settings.loyalty.enabled && settings.loyalty.mode === "cashback"
                ? ` — e você ainda ganha ${settings.loyalty.cashbackPercent}% de cashback a cada pedido entregue.`
                : "."}
            </p>
          </div>
          <div className="flex gap-2">
            <input
              value={repeatPhone}
              onChange={(e) => setRepeatPhone(e.target.value)}
              placeholder="(44) 99999-9999"
              inputMode="tel"
              aria-label="Telefone para repetir o último pedido"
              className={`${inputCls} sm:w-52`}
            />
            <button onClick={repeatLastOrder} className={`${btnPrimary} shrink-0`}>Repetir pedido</button>
          </div>
        </div>
      </section>

      {/* Busca + categorias */}
      <section id="cardapio" className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-4 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-extrabold tracking-[0.22em] text-brasa">CARDÁPIO</p>
            <h2 className="mt-1 text-3xl font-black">Escolha, adicione e envie</h2>
            <p className="mt-1 text-sand">
              Preço e estoque atualizados — item esgotado não entra no pedido.
            </p>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar no cardápio…"
            aria-label="Buscar no cardápio"
            className={`${inputCls} sm:max-w-xs`}
          />
        </div>
        <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {[{ id: "todas", name: "Todos" }, ...categories].map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={`shrink-0 rounded-full border px-4 py-2 font-bold transition ${
                category === c.id
                  ? "border-brasa bg-brasa text-[#1c1005]"
                  : "border-cream/15 bg-panel text-sand hover:border-brasa hover:text-cream"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </section>

      {/* Destaques */}
      {category === "todas" && !search && featured.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-2 pt-4 sm:px-6">
          <h3 className="mb-3 text-lg font-extrabold">⭐ Destaques da casa</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} onOpen={() => openDetail(p)} compact />
            ))}
          </div>
        </section>
      )}

      {/* Grade */}
      <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {visible.length === 0 ? (
          <EmptyState
            title="Nada encontrado por aqui"
            hint="Tente outro termo de busca ou categoria."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((p) => (
              <ProductCard key={p.id} product={p} onOpen={() => openDetail(p)} />
            ))}
          </div>
        )}
      </section>

      {/* Como funciona */}
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <p className="text-xs font-extrabold tracking-[0.22em] text-brasa">COMO FUNCIONA</p>
        <h2 className="mt-1 text-3xl font-black">Do clique à chapa em 3 passos</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["1", "Monte o pedido", "Escolha os itens, adicionais e o ponto da carne. O total aparece na hora, com cupom e taxa por bairro."],
            ["2", "Confirme e acompanhe", "Você recebe um código e acompanha o status: confirmado, preparando, saiu para entrega."],
            ["3", "Receba ou retire", "Pix, cartão ou dinheiro na entrega — ou retirada no balcão sem taxa."],
          ].map(([n, t, d]) => (
            <div key={n} className="rounded-2xl border border-cream/10 bg-panel p-5">
              <div className="mb-3 grid h-10 w-10 place-items-center rounded-full bg-brasa font-black text-[#1c1005]">
                {n}
              </div>
              <h3 className="font-extrabold">{t}</h3>
              <p className="mt-1 text-sm text-sand">{d}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-cream/10 bg-panel p-5">
            <h3 className="font-extrabold">Horários</h3>
            <ul className="mt-2 space-y-1 text-sm text-sand">
              {settings.hours.map((h) => (
                <li key={h.day} className="flex justify-between">
                  <span>{h.day}</span>
                  <span>{h.closed ? "Fechado" : `${h.open} às ${h.close}`}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-cream/10 bg-panel p-5">
            <h3 className="font-extrabold">Áreas de entrega</h3>
            <ul className="mt-2 space-y-1 text-sm text-sand">
              {state.zones
                .filter((z) => z.active)
                .map((z) => (
                  <li key={z.id} className="flex justify-between gap-3">
                    <span>{z.name}</span>
                    <span className="shrink-0">
                      {money(z.fee)} · {z.eta}
                    </span>
                  </li>
                ))}
              <li className="flex justify-between">
                <span>Retirada no balcão</span>
                <span>Grátis</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <Tracking toast={toast} />

      {/* Barra de carrinho mobile */}
      {cartCount > 0 && !cartOpen && (
        <button
          onClick={openCart}
          className="fixed inset-x-4 bottom-4 z-[60] flex items-center justify-between rounded-full bg-brasa px-5 py-4 font-extrabold text-[#1c1005] shadow-2xl sm:left-auto sm:right-6 sm:w-80"
        >
          <span>Ver pedido · {cartCount} {cartCount === 1 ? "item" : "itens"}</span>
          <span>{money(subtotal)}</span>
        </button>
      )}

      {detail && (
        <ProductModal
          product={detail}
          alreadyInCart={cartQtyByProduct.get(detail.id) ?? 0}
          onClose={() => setDetail(null)}
          onAdd={(line) => {
            addToCart(line);
            setDetail(null);
          }}
        />
      )}

      {cartOpen && (
        <CartDrawer
          mesa={mesa}
          origin={origin}
          onSuggest={(product) => addToCart({ productId: product.id, qty: 1, extraIds: [] })}
          cart={cart}
          setCart={setCart}
          lineUnit={lineUnit}
          subtotal={subtotal}
          onClose={() => setCartOpen(false)}
          onConfirmed={(order) => {
            setCart([]);
            setCartOpen(false);
            setConfirmed(order);
          }}
          placeOrder={placeOrder}
          toast={toast}
        />
      )}

      {confirmed && (
        <Modal title="Pedido confirmado 🎉" onClose={() => setConfirmed(null)}>
          <div className="space-y-3 text-sand">
            <p>
              Código do pedido:{" "}
              <strong className="text-xl text-cream">{confirmed.code}</strong>
            </p>
            <p>
              Total de <strong className="text-cream">{money(confirmed.total)}</strong> ·{" "}
              {confirmed.scheduledFor
                ? `agendado para ${new Date(confirmed.scheduledFor).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
                : confirmed.mode === "mesa"
                  ? `mesa ${confirmed.tableNumber ?? ""} — já caiu na cozinha`
                  : confirmed.mode === "entrega"
                    ? `entrega em ${settings.etaDefault}`
                    : "retirada no balcão"}
              . Guarde o código e o telefone para acompanhar o status aqui na
              página.
            </p>
            {(confirmed.cashbackEarned ?? 0) > 0 && (
              <p className="rounded-xl bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-400">
                💰 Você vai ganhar {money(confirmed.cashbackEarned!)} de cashback quando o pedido for entregue.
              </p>
            )}
            {confirmed.payment === "pix" && (
              <p className="rounded-xl bg-coal px-4 py-3 text-sm">
                Chave Pix (demonstração):{" "}
                <strong className="text-cream">{settings.pixKey}</strong>
              </p>
            )}
            <div className="flex flex-wrap gap-3 pt-1">
              <a
                className={btnPrimary}
                target="_blank"
                onClick={() => track("Contact", { value: confirmed.total, detail: `WhatsApp do pedido ${confirmed.code}` })}
                rel="noreferrer"
                href={`https://wa.me/${settings.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(
                  `Olá, ${settings.storeName}! Fiz o pedido ${confirmed.code} pelo cardápio online. Total: ${money(confirmed.total)}.`,
                )}`}
              >
                Enviar pelo WhatsApp
              </a>
              <button className={btnGhost} onClick={() => setConfirmed(null)}>
                Continuar navegando
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ProductCard({
  product,
  onOpen,
  compact,
}: {
  product: Product;
  onOpen: () => void;
  compact?: boolean;
}) {
  const soldOut = product.stock <= 0;
  const low = !soldOut && product.stock <= product.minStock;
  const price = productPrice(product);
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-cream/10 bg-panel">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          className={`${compact ? "h-36" : "h-44"} w-full object-cover ${soldOut ? "grayscale" : ""}`}
        />
        {soldOut && (
          <span className="absolute left-3 top-3 rounded-full bg-red-600 px-3 py-1 text-xs font-extrabold text-white">
            ESGOTADO
          </span>
        )}
        {low && (
          <span className="absolute left-3 top-3 rounded-full bg-amber-500 px-3 py-1 text-xs font-extrabold text-[#1c1005]">
            Últimas {product.stock} un.
          </span>
        )}
        {product.promoPrice != null && product.promoPrice < product.price && (
          <span className="absolute right-3 top-3 rounded-full bg-emerald-500 px-3 py-1 text-xs font-extrabold text-[#062b16]">
            {product.offerOfDay ? "OFERTA DO DIA" : "PROMOÇÃO"}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="font-extrabold leading-snug">{product.name}</h3>
        {(product.badges?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {product.badges!.map((b) => (
              <span key={b} className="rounded-full bg-brasa/15 px-2.5 py-0.5 text-[11px] font-extrabold text-brasa2">
                {BADGE_LABEL[b]}
              </span>
            ))}
          </div>
        )}
        <p className="flex-1 text-sm text-sand">{product.description}</p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <div>
            {product.promoPrice != null && product.promoPrice < product.price && (
              <span className="mr-2 text-sm text-sand line-through">{money(product.price)}</span>
            )}
            <span className="text-lg font-black">{money(price)}</span>
          </div>
          <button
            onClick={onOpen}
            disabled={soldOut}
            className="rounded-full bg-brasa px-4 py-2 font-extrabold text-[#1c1005] transition hover:bg-brasa2 disabled:cursor-not-allowed disabled:bg-cream/10 disabled:text-sand"
          >
            {soldOut ? "Esgotado" : "Adicionar +"}
          </button>
        </div>
      </div>
    </article>
  );
}

function ProductModal({
  product,
  alreadyInCart,
  onClose,
  onAdd,
}: {
  product: Product;
  alreadyInCart: number;
  onClose: () => void;
  onAdd: (line: Omit<CartLine, "key">) => void;
}) {
  const { state } = useStore();
  const extras = state.extras.filter((e) => e.active && product.extraIds.includes(e.id));
  const maxQty = Math.max(0, product.stock - alreadyInCart);
  const [qty, setQty] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [point, setPoint] = useState(POINTS[1]);
  const [obs, setObs] = useState("");
  const unit =
    productPrice(product) +
    selected.reduce((s, id) => s + (extras.find((e) => e.id === id)?.price ?? 0), 0);

  return (
    <Modal title={product.name} onClose={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={product.image}
        alt={product.name}
        className="mb-4 h-48 w-full rounded-2xl object-cover"
      />
      <p className="text-sand">{product.description}</p>
      <p className="mt-2 text-sm text-sand">
        Estoque disponível: <strong className="text-cream">{product.stock} un.</strong>
        {alreadyInCart > 0 && ` (${alreadyInCart} já no seu pedido)`}
      </p>

      {product.meatPoint && (
        <div className="mt-5">
          <span className="mb-2 block text-sm font-semibold text-sand">Ponto da carne</span>
          <div className="flex flex-wrap gap-2">
            {POINTS.map((p) => (
              <button
                key={p}
                onClick={() => setPoint(p)}
                className={`rounded-full border px-4 py-2 font-bold ${
                  point === p
                    ? "border-brasa bg-brasa text-[#1c1005]"
                    : "border-cream/15 text-sand"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {extras.length > 0 && (
        <div className="mt-5">
          <span className="mb-2 block text-sm font-semibold text-sand">Adicionais</span>
          <div className="space-y-2">
            {extras.map((e) => {
              const checked = selected.includes(e.id);
              return (
                <label
                  key={e.id}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-cream/10 bg-coal px-4 py-3"
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelected((prev) =>
                          checked ? prev.filter((x) => x !== e.id) : [...prev, e.id],
                        )
                      }
                      className="h-5 w-5 accent-[#ff7a1a]"
                    />
                    {e.name}
                  </span>
                  <span className="font-bold text-brasa2">+ {money(e.price)}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-5">
        <Field label="Observação (opcional)">
          <input
            value={obs}
            onChange={(e) => setObs(e.target.value)}
            placeholder="Ex.: sem cebola, molho à parte…"
            className={inputCls}
          />
        </Field>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            aria-label="Diminuir quantidade"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="grid h-10 w-10 place-items-center rounded-full border border-cream/20 text-xl font-black"
          >
            −
          </button>
          <strong className="min-w-6 text-center">{qty}</strong>
          <button
            aria-label="Aumentar quantidade"
            onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
            disabled={qty >= maxQty}
            className="grid h-10 w-10 place-items-center rounded-full border border-cream/20 text-xl font-black disabled:opacity-30"
          >
            +
          </button>
        </div>
        <button
          className={btnPrimary}
          disabled={maxQty === 0}
          onClick={() =>
            onAdd({
              productId: product.id,
              qty,
              extraIds: selected,
              point: product.meatPoint ? point : undefined,
              obs: obs.trim() || undefined,
            })
          }
        >
          Adicionar · {money(unit * qty)}
        </button>
      </div>
      {maxQty === 0 && (
        <p className="mt-3 text-sm text-red-400">
          Você já colocou todo o estoque disponível deste item no pedido.
        </p>
      )}
    </Modal>
  );
}

function CartDrawer({
  mesa,
  origin,
  onSuggest,
  cart,
  setCart,
  lineUnit,
  subtotal,
  onClose,
  onConfirmed,
  placeOrder,
  toast,
}: {
  mesa: number | null;
  origin: OrderOrigin;
  onSuggest: (product: Product) => void;
  cart: CartLine[];
  setCart: React.Dispatch<React.SetStateAction<CartLine[]>>;
  lineUnit: (line: CartLine) => number;
  subtotal: number;
  onClose: () => void;
  onConfirmed: (order: Order) => void;
  placeOrder: ReturnType<typeof useStore>["placeOrder"];
  toast: (msg: string) => void;
}) {
  const { state, update, track } = useStore();
  const { settings } = state;
  const open = isStoreOpen(settings);
  const zones = state.zones.filter((z) => z.active);

  const [mode, setMode] = useState<"entrega" | "retirada">(
    settings.deliveryEnabled ? "entrega" : "retirada",
  );
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [payment, setPayment] = useState<Order["payment"]>("pix");
  const [changeFor, setChangeFor] = useState("");
  const [obs, setObs] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [when, setWhen] = useState<"agora" | "agendar">("agora");
  const [scheduledFor, setScheduledFor] = useState("");
  const [useCashback, setUseCashback] = useState(true);

  const effectiveMode = mesa != null ? "mesa" : mode;
  const zone = zones.find((z) => z.id === zoneId);
  const fee = effectiveMode === "entrega" ? zone?.fee ?? 0 : 0;
  const minOrder =
    effectiveMode === "entrega" ? zone?.minOrder ?? settings.minOrderDefault : 0;

  // Fidelidade: saldo pelo telefone informado
  const phoneDigits = phone.replace(/\D/g, "");
  const loyaltyAccount = state.loyalty.find((a) => a.phone === phoneDigits);
  const loyaltyBalance = !settings.loyalty.enabled
    ? 0
    : settings.loyalty.mode === "cashback"
      ? loyaltyAccount?.balance ?? 0
      : Math.round((loyaltyAccount?.points ?? 0) * settings.loyalty.pointValue * 100) / 100;

  // Venda sugestiva: bebidas, acompanhamentos e sobremesas fora do carrinho
  const suggestCats = state.categories
    .filter((c) => /bebida|acompanhamento|sobremesa/i.test(c.name))
    .map((c) => c.id);
  const suggestions = state.products
    .filter(
      (p) =>
        p.active &&
        p.stock > 0 &&
        suggestCats.includes(p.categoryId) &&
        !cart.some((l) => l.productId === p.id),
    )
    .slice(0, 4);

  // Carrinho abandonado: registra para recuperação quando há telefone válido
  useEffect(() => {
    if (cart.length === 0 || phoneDigits.length < 10) return;
    const timer = setTimeout(() => {
      update((draft) => {
        const summary = cart
          .map((l) => `${l.qty}× ${draft.products.find((x) => x.id === l.productId)?.name ?? "item"}`)
          .join(", ");
        const existing = draft.abandonedCarts.find(
          (c) => c.phone.replace(/\D/g, "") === phoneDigits && !c.demo,
        );
        if (existing) {
          existing.name = name.trim() || existing.name;
          existing.summary = summary;
          existing.total = Math.round(subtotal * 100) / 100;
          existing.originLabel = origin.label;
          existing.updatedAt = new Date().toISOString();
        } else {
          draft.abandonedCarts.unshift({
            id: uid(),
            name: name.trim() || "Cliente do cardápio",
            phone: phoneDigits,
            summary,
            total: Math.round(subtotal * 100) / 100,
            originLabel: origin.label,
            updatedAt: new Date().toISOString(),
          });
        }
        return draft;
      });
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, phoneDigits, name, subtotal]);

  const coupon = couponCode
    ? state.coupons.find((c) => c.code.toUpperCase() === couponCode.toUpperCase())
    : undefined;
  const discount = coupon
    ? coupon.type === "percent"
      ? Math.min(subtotal, (subtotal * coupon.value) / 100)
      : Math.min(subtotal, coupon.value)
    : 0;
  const cashbackUsed = useCashback
    ? Math.min(loyaltyBalance, Math.max(0, subtotal - discount))
    : 0;
  const total = Math.max(0, subtotal - discount - cashbackUsed) + fee;

  function validateCoupon(code: string): string | null {
    const found = state.coupons.find(
      (c) => c.code.toUpperCase() === code.trim().toUpperCase(),
    );
    if (!found || !found.active) return "Cupom inválido ou inativo.";
    if (found.expiresAt < new Date().toISOString().slice(0, 10))
      return "Este cupom já venceu.";
    if (found.usageLimit != null && found.usedCount >= found.usageLimit)
      return "Este cupom atingiu o limite de usos.";
    if (subtotal < found.minOrder)
      return `Cupom válido para pedidos a partir de ${money(found.minOrder)}.`;
    return null;
  }

  function applyCoupon() {
    const problem = validateCoupon(couponInput);
    if (problem) {
      setError(problem);
      setCouponCode(null);
      return;
    }
    setError(null);
    setCouponCode(couponInput.trim().toUpperCase());
    toast("Cupom aplicado 🎉");
  }

  function changeQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.key !== key) return line;
          const product = state.products.find((p) => p.id === line.productId);
          const others = prev
            .filter((l) => l.key !== key && l.productId === line.productId)
            .reduce((s, l) => s + l.qty, 0);
          const max = product ? Math.max(0, product.stock - others) : line.qty;
          return { ...line, qty: Math.min(max, line.qty + delta) };
        })
        .filter((line) => line.qty > 0),
    );
  }

  function submit() {
    setError(null);
    if (!open && when === "agora")
      return setError("A loja está fechada agora. Agende para o horário de funcionamento ou volte mais tarde.");
    if (when === "agendar") {
      if (!scheduledFor) return setError("Escolha a data e o horário do agendamento.");
      const whenDate = new Date(scheduledFor);
      if (Number.isNaN(whenDate.getTime()) || whenDate.getTime() < Date.now() + 10 * 60000)
        return setError("Agende para pelo menos 10 minutos a partir de agora.");
      const dayHours = settings.hours[whenDate.getDay()];
      const minutes = whenDate.getHours() * 60 + whenDate.getMinutes();
      const [oh, om] = (dayHours?.open ?? "0:0").split(":").map(Number);
      const [ch, cm] = (dayHours?.close ?? "0:0").split(":").map(Number);
      if (!dayHours || dayHours.closed || minutes < oh * 60 + om || minutes > ch * 60 + cm)
        return setError(
          `Nesse dia/horário a loja não funciona (${dayHours?.day ?? ""}: ${dayHours?.closed ? "fechado" : `${dayHours?.open} às ${dayHours?.close}`}).`,
        );
    }
    if (cart.length === 0) return setError("Seu pedido está vazio.");
    if (!name.trim()) return setError("Informe seu nome para identificarmos o pedido.");
    if (phone.replace(/\D/g, "").length < 10)
      return setError("Informe um telefone/WhatsApp válido com DDD.");
    if (effectiveMode === "entrega" && !zone) return setError("Escolha a zona de entrega.");
    if (effectiveMode === "entrega" && address.trim().length < 8)
      return setError("Informe o endereço completo de entrega.");
    if (subtotal < minOrder)
      return setError(
        `Pedido mínimo de ${money(minOrder)} para esta zona. Faltam ${money(minOrder - subtotal)}.`,
      );
    if (couponCode) {
      const problem = validateCoupon(couponCode);
      if (problem) return setError(problem);
    }
    // Revalida estoque agregado
    const byProduct = new Map<string, number>();
    for (const line of cart)
      byProduct.set(line.productId, (byProduct.get(line.productId) ?? 0) + line.qty);
    for (const [productId, qty] of byProduct) {
      const product = state.products.find((p) => p.id === productId);
      if (!product || qty > product.stock)
        return setError(`Estoque insuficiente de ${product?.name ?? "um item"}. Ajuste o pedido.`);
    }

    const order = placeOrder({
      customerName: name.trim(),
      phone: phone.replace(/\D/g, ""),
      mode: effectiveMode,
      channel: mesa != null ? "mesa" : "cardapio",
      origin,
      tableNumber: mesa ?? undefined,
      scheduledFor: when === "agendar" ? new Date(scheduledFor).toISOString() : undefined,
      cashbackUsed: cashbackUsed > 0 ? Math.round(cashbackUsed * 100) / 100 : undefined,
      zoneId: effectiveMode === "entrega" ? zone?.id : undefined,
      zoneName: effectiveMode === "entrega" ? zone?.name : undefined,
      address: effectiveMode === "entrega" ? address.trim() : undefined,
      payment,
      changeFor:
        payment === "dinheiro" && changeFor ? Number(changeFor.replace(",", ".")) : undefined,
      obs: obs.trim() || undefined,
      items: cart.map((line) => {
        const product = state.products.find((p) => p.id === line.productId)!;
        return {
          productId: product.id,
          name: product.name,
          unitPrice: productPrice(product),
          cost: product.cost ?? 0,
          qty: line.qty,
          extras: line.extraIds.map((id) => {
            const extra = state.extras.find((e) => e.id === id)!;
            return { name: extra.name, price: extra.price };
          }),
          point: line.point,
          obs: line.obs,
        };
      }),
      subtotal,
      discount,
      fee,
      total,
      couponCode: couponCode ?? undefined,
    });
    try { window.localStorage.setItem("brasa-burger-phone", phone); } catch { /* ignore */ }
    track("Purchase", {
      value: order.total,
      content_ids: order.items.map((i) => i.productId),
      num_items: order.items.reduce((sum, i) => sum + i.qty, 0),
      detail: `Pedido ${order.code} · origem ${origin.label}`,
    });
    onConfirmed(order);
  }

  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} aria-hidden />
      <aside
        aria-label="Seu pedido"
        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-cream/15 bg-panel"
      >
        <div className="flex items-center justify-between border-b border-cream/10 p-5">
          <h3 className="text-lg font-extrabold">Seu pedido</h3>
          <button
            onClick={onClose}
            aria-label="Fechar pedido"
            className="grid h-9 w-9 place-items-center rounded-full border border-cream/20 text-lg"
          >
            ×
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {!open && when === "agora" && (
            <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              A loja está fechada agora ({todayHoursLabel(settings).toLowerCase()}).
              Você pode agendar o pedido para o horário de funcionamento aqui embaixo.
            </p>
          )}
          {mesa != null && (
            <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 font-bold text-emerald-300">
              🪑 Pedido da Mesa {mesa} — sem taxa de entrega, cai direto na cozinha.
            </p>
          )}

          {cart.length === 0 ? (
            <EmptyState title="Seu pedido está vazio" hint="Escolha algo no cardápio para começar." />
          ) : (
            <div className="space-y-3">
              {cart.map((line) => {
                const product = state.products.find((p) => p.id === line.productId);
                if (!product) return null;
                const extraNames = line.extraIds
                  .map((id) => state.extras.find((e) => e.id === id)?.name)
                  .filter(Boolean)
                  .join(", ");
                return (
                  <div key={line.key} className="rounded-2xl bg-panel2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-extrabold leading-snug">{product.name}</h4>
                        <p className="text-sm text-sand">
                          {[line.point, extraNames, line.obs].filter(Boolean).join(" · ") ||
                            money(lineUnit(line)) + " cada"}
                        </p>
                      </div>
                      <strong>{money(lineUnit(line) * line.qty)}</strong>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <button
                        aria-label="Diminuir"
                        onClick={() => changeQty(line.key, -1)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-cream/20 font-black"
                      >
                        −
                      </button>
                      <strong className="min-w-5 text-center">{line.qty}</strong>
                      <button
                        aria-label="Aumentar"
                        onClick={() => changeQty(line.key, 1)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-cream/20 font-black"
                      >
                        +
                      </button>
                      <button
                        onClick={() => setCart((prev) => prev.filter((l) => l.key !== line.key))}
                        className="ml-auto text-sm font-bold text-red-400 hover:underline"
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {cart.length > 0 && suggestions.length > 0 && (
            <div>
              <span className="mb-2 block text-sm font-semibold text-sand">
                🍟 Complete seu pedido
              </span>
              <div className="grid grid-cols-2 gap-2">
                {suggestions.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onSuggest(p)}
                    className="flex items-center gap-2.5 rounded-2xl bg-panel2 p-2.5 text-left transition hover:border hover:border-brasa"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image} alt={p.name} loading="lazy" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                    <span className="min-w-0 flex-1">
                      <strong className="block text-[13px] leading-tight line-clamp-2">{p.name}</strong>
                      <span className="whitespace-nowrap text-sm font-bold text-brasa2">+ {money(productPrice(p))}</span>
                    </span>
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brasa font-black text-[#1c1005]">+</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mesa == null && (
          <div>
            <span className="mb-2 block text-sm font-semibold text-sand">
              Como você quer receber?
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={!settings.deliveryEnabled}
                onClick={() => setMode("entrega")}
                className={`rounded-xl border px-3 py-3 font-extrabold disabled:opacity-30 ${
                  mode === "entrega"
                    ? "border-brasa bg-brasa text-[#1c1005]"
                    : "border-cream/15 text-sand"
                }`}
              >
                Entrega
              </button>
              <button
                disabled={!settings.pickupEnabled}
                onClick={() => setMode("retirada")}
                className={`rounded-xl border px-3 py-3 font-extrabold disabled:opacity-30 ${
                  mode === "retirada"
                    ? "border-brasa bg-brasa text-[#1c1005]"
                    : "border-cream/15 text-sand"
                }`}
              >
                Retirada · grátis
              </button>
            </div>
          </div>

          )}

          {effectiveMode === "entrega" && (
            <Field label="Zona de entrega">
              <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className={inputCls}>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} — {money(z.fee)} · {z.eta}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Seu nome">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Maria Silva" className={inputCls} autoComplete="name" />
            </Field>
            <Field label="Telefone / WhatsApp">
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(44) 99999-9999" className={inputCls} inputMode="tel" autoComplete="tel" />
            </Field>
          </div>

          {effectiveMode === "entrega" && (
            <Field label="Endereço de entrega">
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Rua, número, bairro e referência" className={inputCls} autoComplete="street-address" />
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Forma de pagamento">
              <select
                value={payment}
                onChange={(e) => setPayment(e.target.value as Order["payment"])}
                className={inputCls}
              >
                {settings.payments.pix && <option value="pix">Pix</option>}
                {settings.payments.cartao && <option value="cartao">Cartão na entrega/retirada</option>}
                {settings.payments.dinheiro && <option value="dinheiro">Dinheiro</option>}
              </select>
            </Field>
            {payment === "dinheiro" && (
              <Field label="Troco para (opcional)">
                <input value={changeFor} onChange={(e) => setChangeFor(e.target.value)} placeholder="Ex.: 50" inputMode="decimal" className={inputCls} />
              </Field>
            )}
          </div>

          <Field label="Observações gerais (opcional)">
            <textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} placeholder="Ex.: interfone quebrado, chamar no WhatsApp…" className={inputCls} />
          </Field>

          <div>
            <span className="mb-2 block text-sm font-semibold text-sand">Quando?</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setWhen("agora")}
                className={`rounded-xl border px-3 py-3 font-extrabold ${when === "agora" ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}
              >
                Pedir agora
              </button>
              <button
                onClick={() => setWhen("agendar")}
                className={`rounded-xl border px-3 py-3 font-extrabold ${when === "agendar" ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}
              >
                📅 Agendar
              </button>
            </div>
            {when === "agendar" && (
              <div className="mt-3">
                <Field label="Data e horário (dentro do funcionamento)">
                  <input
                    type="datetime-local"
                    value={scheduledFor}
                    onChange={(e) => setScheduledFor(e.target.value)}
                    className={inputCls}
                  />
                </Field>
              </div>
            )}
          </div>

          {settings.loyalty.enabled && loyaltyBalance > 0 && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
              <span className="font-bold text-emerald-300">
                💰 Você tem {money(loyaltyBalance)} de {settings.loyalty.mode === "cashback" ? "cashback" : `saldo (${loyaltyAccount?.points ?? 0} pontos)`}
                <span className="block text-sm font-semibold text-emerald-200/80">
                  Usar {money(Math.min(loyaltyBalance, Math.max(0, subtotal - discount)))} de desconto neste pedido
                </span>
              </span>
              <input
                type="checkbox"
                checked={useCashback}
                onChange={(e) => setUseCashback(e.target.checked)}
                className="h-6 w-6 shrink-0 accent-emerald-500"
              />
            </label>
          )}

          <div>
            <span className="mb-2 block text-sm font-semibold text-sand">Cupom de desconto</span>
            <div className="flex gap-2">
              <input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Ex.: BRASA10"
                className={inputCls}
              />
              <button onClick={applyCoupon} className={`${btnGhost} shrink-0`}>
                Aplicar
              </button>
            </div>
            {couponCode && discount > 0 && (
              <p className="mt-2 text-sm font-bold text-emerald-400">
                Cupom {couponCode} aplicado: −{money(discount)}
              </p>
            )}
          </div>

          <div className="space-y-1.5 border-t border-cream/10 pt-4 text-sand">
            <div className="flex justify-between"><span>Subtotal</span><span>{money(subtotal)}</span></div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-400"><span>Desconto</span><span>−{money(discount)}</span></div>
            )}
            {cashbackUsed > 0 && (
              <div className="flex justify-between text-emerald-400"><span>Cashback usado</span><span>−{money(cashbackUsed)}</span></div>
            )}
            <div className="flex justify-between">
              <span>{effectiveMode === "entrega" ? "Taxa de entrega" : effectiveMode === "mesa" ? "Mesa" : "Retirada"}</span>
              <span>{money(fee)}</span>
            </div>
            {minOrder > 0 && subtotal < minOrder && cart.length > 0 && (
              <p className="text-sm text-amber-400">
                Faltam {money(minOrder - subtotal)} para o pedido mínimo de {money(minOrder)}.
              </p>
            )}
            <div className="flex justify-between pt-1 text-lg font-black text-cream">
              <span>Total</span><span>{money(total)}</span>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">
              {error}
            </p>
          )}
        </div>

        <div className="border-t border-cream/10 p-5">
          <button onClick={submit} disabled={cart.length === 0} className={`${btnPrimary} w-full py-4 text-base`}>
            Confirmar pedido · {money(total)}
          </button>
          <p className="mt-2 text-center text-xs text-sand">
            Demonstração: nenhum pedido real é enviado e nenhum pagamento é cobrado.
          </p>
        </div>
      </aside>
    </div>
  );
}

function Tracking({ toast }: { toast: (msg: string) => void }) {
  const { state, update, track } = useStore();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [found, setFound] = useState<Order | null | "none">(null);

  function search() {
    const order = state.orders.find(
      (o) =>
        o.code.toUpperCase() === code.trim().toUpperCase() &&
        o.phone.replace(/\D/g, "") === phone.replace(/\D/g, ""),
    );
    setFound(order ?? "none");
    if (!order) toast("Pedido não encontrado com esse código e telefone");
  }

  // Mantém o status exibido sincronizado com o estado (ex.: admin avançou).
  const live =
    found && found !== "none"
      ? state.orders.find((o) => o.id === found.id) ?? found
      : found;

  return (
    <section id="acompanhar" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-8 pb-16 sm:px-6">
      <p className="text-xs font-extrabold tracking-[0.22em] text-brasa">ACOMPANHAR PEDIDO</p>
      <h2 className="mt-1 text-3xl font-black">Onde está meu pedido?</h2>
      <p className="mt-1 text-sand">
        Informe o código recebido na confirmação e o telefone usado no pedido.
        Dica da demo: experimente <strong className="text-cream">BB-DEMO01</strong> com{" "}
        <strong className="text-cream">44999990001</strong>.
      </p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Código (ex.: BB-ABC123)" className={inputCls} aria-label="Código do pedido" />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Telefone com DDD" className={inputCls} aria-label="Telefone do pedido" inputMode="tel" />
        <button onClick={search} className={`${btnPrimary} shrink-0`}>Buscar</button>
      </div>

      {live === "none" && (
        <div className="mt-5">
          <EmptyState title="Pedido não encontrado" hint="Confira o código e o telefone exatamente como foram usados no pedido." />
        </div>
      )}

      {live && live !== "none" && (
        <div className="mt-5 rounded-2xl border border-cream/10 bg-panel p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-extrabold">
              Pedido {live.code} · {live.customerName}
            </h3>
            <span className="font-black">{money(live.total)}</span>
          </div>
          <p className="mt-1 text-sm text-sand">
            {new Date(live.createdAt).toLocaleString("pt-BR")} ·{" "}
            {live.mode === "entrega"
              ? `Entrega — ${live.zoneName ?? ""}`
              : live.mode === "mesa"
                ? `Mesa ${live.tableNumber ?? ""}`
                : "Retirada no balcão"}{" "}
            ·{" "}
            {live.payment === "pix" ? "Pix" : live.payment === "cartao" ? "Cartão" : "Dinheiro"}
          </p>
          <ul className="mt-3 space-y-1 text-sm text-sand">
            {live.items.map((i, idx) => (
              <li key={idx}>
                {i.qty}× {i.name}
                {i.extras.length > 0 && ` (+ ${i.extras.map((e) => e.name).join(", ")})`}
                {i.point && ` · ${i.point}`}
              </li>
            ))}
          </ul>

          {live.scheduledFor && live.status !== "entregue" && live.status !== "cancelado" && (
            <p className="mt-3 rounded-xl bg-brasa/10 px-4 py-3 font-bold text-brasa2">
              📅 Agendado para {new Date(live.scheduledFor).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
            </p>
          )}
          {live.driverName && live.mode === "entrega" && live.status !== "cancelado" && (
            <p className="mt-3 rounded-xl bg-panel2 px-4 py-3 font-bold">
              🛵 Entregador: {live.driverName}
              {live.status === "saiu" ? " — já saiu com seu pedido!" : ""}
            </p>
          )}

          {live.status === "cancelado" ? (
            <p className="mt-5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 font-bold text-red-300">
              Este pedido foi cancelado. Se foi engano, fale com a loja pelo WhatsApp.
            </p>
          ) : (
            <ol className="mt-6 grid gap-3 sm:grid-cols-5">
              {STATUS_FLOW.map((status, idx) => {
                const current = STATUS_FLOW.indexOf(live.status);
                const done = idx <= current;
                return (
                  <li key={status} className="flex items-center gap-2.5 sm:flex-col sm:text-center">
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 font-black ${
                        done
                          ? "border-brasa bg-brasa text-[#1c1005]"
                          : "border-cream/20 text-sand"
                      }`}
                    >
                      {done ? "✓" : idx + 1}
                    </span>
                    <span className={`text-sm font-bold ${done ? "text-cream" : "text-sand"}`}>
                      {status === "saiu"
                        ? live.mode === "entrega"
                          ? "Saiu para entrega"
                          : "Pronto para retirar"
                        : STATUS_LABEL[status]}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {live.status === "entregue" &&
            (live.rating ? (
              <p className="mt-5 rounded-xl bg-emerald-500/10 px-4 py-3 font-bold text-emerald-300">
                ⭐ Você avaliou com {live.rating.stars} {live.rating.stars === 1 ? "estrela" : "estrelas"}. Obrigado!
              </p>
            ) : (
              <div className="mt-5 rounded-2xl bg-panel2 p-4">
                <p className="font-extrabold">Como foi seu pedido?</p>
                <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Avaliação em estrelas">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      onClick={() => setStars(n)}
                      aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
                      className={`text-3xl leading-none transition ${n <= stars ? "text-brasa2" : "text-cream/25"}`}
                    >
                      ★
                    </button>
                  ))}
                </div>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={2}
                  placeholder="Conta pra gente (opcional)…"
                  className={`${inputCls} mt-3`}
                />
                <button
                  className={`${btnPrimary} mt-3`}
                  disabled={stars === 0}
                  onClick={() => {
                    update((draft) => {
                      const order = draft.orders.find((o) => o.id === live.id);
                      if (order)
                        order.rating = {
                          stars,
                          comment: comment.trim() || undefined,
                          at: new Date().toISOString(),
                        };
                      return draft;
                    });
                    toast("Avaliação enviada. Obrigado! ⭐");
                  }}
                >
                  Enviar avaliação
                </button>
              </div>
            ))}

          <a
            className={`${btnGhost} mt-5`}
            target="_blank"
            rel="noreferrer"
            onClick={() => track("Contact", { detail: `WhatsApp no acompanhamento ${live.code}` })}
            href={`https://wa.me/${state.settings.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`Olá! Quero falar sobre o pedido ${live.code}.`)}`}
          >
            Falar com a loja no WhatsApp
          </a>
        </div>
      )}
    </section>
  );
}
