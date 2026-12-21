"use client";

/**
 * Operação do dia a dia (demonstração): cozinha (KDS), balcão/telefone (PDV),
 * entregadores e caixa do turno. Tudo lê/grava no mesmo estado local da demo.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import type { CashSession, Driver, Order, OrderChannel, OrderStatus } from "@/lib/types";
import { CHANNEL_LABEL, STATUS_LABEL, money, productPrice, uid } from "@/lib/types";
import { EmptyState, Field, btnGhost, btnPrimary, cardCls, inputCls } from "./ui";

type Toast = (m: string) => void;

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

const sameDay = (iso: string, ref = new Date()) => {
  const d = new Date(iso);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
};

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

const dateTimeLabel = (iso: string) =>
  `${new Date(iso).toLocaleDateString("pt-BR")} às ${timeLabel(iso)}`;

/** Aceita "150", "150,00", "1.250,50" e "150.50". Retorna null se inválido. */
function parseAmount(raw: string): number | null {
  const clean = raw.trim().replace(/R\$\s?/g, "").replace(/\s/g, "");
  if (!clean) return null;
  const normalized = clean.includes(",")
    ? clean.replace(/\./g, "").replace(",", ".")
    : clean;
  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length === 10)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return raw;
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const PAYMENT_LABEL: Record<Order["payment"], string> = {
  pix: "Pix",
  cartao: "Cartão",
  dinheiro: "Dinheiro",
};

function SectionHeader({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-2xl font-black">{title}</h3>
        <p className="mt-1 max-w-2xl text-sm text-sand">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function StatBox({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={`${cardCls} min-w-0`}>
      <p className="text-sm font-semibold text-sand">{label}</p>
      <p className="mt-1 truncate text-2xl font-black">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-sand">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 1. KDS — tela da cozinha                                            */
/* ------------------------------------------------------------------ */

const KDS_NEXT: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  novo: { next: "confirmado", label: "✓ Aceitar pedido" },
  confirmado: { next: "preparando", label: "🍳 Começar preparo" },
};

function kdsAdvance(order: Order): { next: OrderStatus; label: string } | null {
  if (order.status === "preparando")
    return {
      next: "saiu",
      label:
        order.mode === "entrega"
          ? "🛵 Pronto — saiu p/ entrega"
          : order.mode === "mesa"
            ? "🍔 Pronto — servir na mesa"
            : "🛍️ Pronto p/ retirada",
    };
  return KDS_NEXT[order.status] ?? null;
}

function elapsedLabel(minutes: number): string {
  if (minutes < 1) return "agora mesmo";
  if (minutes < 60) return `há ${Math.floor(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  return `há ${h}h${m > 0 ? String(m).padStart(2, "0") : ""}`;
}

export function Kds({ toast }: { toast: Toast }) {
  const { state, setOrderStatus } = useStore();
  const [now, setNow] = useState(() => Date.now());
  const [soundOn, setSoundOn] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const prevNewRef = useRef<number | null>(null);

  // Relógio da cozinha: atualiza os tempos a cada ~20 segundos.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(timer);
  }, []);

  const queue = useMemo(
    () =>
      state.orders
        .filter((o) => o.status === "novo" || o.status === "confirmado" || o.status === "preparando")
        .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)),
    [state.orders],
  );
  const newCount = queue.filter((o) => o.status === "novo").length;
  const preparingCount = queue.filter((o) => o.status === "preparando").length;
  const lateCount = queue.filter((o) => {
    const scheduledFuture = o.scheduledFor && +new Date(o.scheduledFor) > now;
    if (scheduledFuture) return false;
    return (now - +new Date(o.acceptedAt ?? o.createdAt)) / 60_000 > 20;
  }).length;

  const playBeep = useCallback((ctx: AudioContext) => {
    // Dois toques curtos, audíveis na cozinha sem assustar ninguém.
    [0, 0.22].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + offset + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.2);
    });
  }, []);

  // Alerta sonoro: só depois que o lojista ativa (clique libera o áudio do navegador).
  useEffect(() => {
    if (prevNewRef.current !== null && newCount > prevNewRef.current && soundOn) {
      const ctx = audioRef.current;
      if (ctx) {
        void ctx.resume().then(() => playBeep(ctx));
      }
      toast("🔔 Pedido novo na cozinha!");
    }
    prevNewRef.current = newCount;
  }, [newCount, soundOn, playBeep, toast]);

  const toggleSound = () => {
    if (soundOn) {
      setSoundOn(false);
      toast("Som de pedido novo desligado.");
      return;
    }
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) {
      toast("Este navegador não suporta o alerta sonoro.");
      return;
    }
    if (!audioRef.current) audioRef.current = new Ctx();
    const ctx = audioRef.current;
    void ctx.resume().then(() => playBeep(ctx));
    setSoundOn(true);
    toast("🔔 Som ativado: você ouve um toque a cada pedido novo.");
  };

  const advance = (order: Order) => {
    const step = kdsAdvance(order);
    if (!step) return;
    setOrderStatus(order.id, step.next);
    toast(
      step.next === "saiu"
        ? `Pedido ${order.code} pronto e fora da cozinha.`
        : `Pedido ${order.code}: ${STATUS_LABEL[step.next].toLowerCase()}.`,
    );
    setNow(Date.now());
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="🍳 Cozinha (KDS)"
        hint="Fila de preparo em tempo real, do pedido mais antigo para o mais novo. Toque no botão grande para avançar cada pedido."
      >
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={soundOn}
          className={soundOn ? btnPrimary : btnGhost}
        >
          {soundOn ? "🔔 Som ativado" : "🔕 Ativar som de pedido novo"}
        </button>
      </SectionHeader>

      <div className="grid grid-cols-3 gap-3">
        <StatBox label="Pedidos novos" value={String(newCount)} hint="esperando aceite" />
        <StatBox label="Em preparo" value={String(preparingCount)} hint="na chapa agora" />
        <StatBox label="Atrasados" value={String(lateCount)} hint="mais de 20 min na fila" />
      </div>

      {queue.length === 0 ? (
        <EmptyState
          title="Cozinha livre por aqui 🎉"
          hint="Nenhum pedido aguardando. Assim que entrar um pedido novo, ele aparece nesta tela."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {queue.map((order) => {
            const scheduledFuture =
              order.scheduledFor != null && +new Date(order.scheduledFor) > now;
            const startedAt = +new Date(order.acceptedAt ?? order.createdAt);
            const minutes = Math.max(0, (now - startedAt) / 60_000);
            const urgency = scheduledFuture
              ? {
                  border: "border-sky-400/60",
                  badge: "bg-sky-500/15 text-sky-300",
                  timer: "text-sky-300",
                }
              : minutes > 20
                ? {
                    border: "border-red-500/70",
                    badge: "bg-red-500/15 text-red-400",
                    timer: "text-red-400",
                  }
                : minutes >= 10
                  ? {
                      border: "border-amber-400/60",
                      badge: "bg-amber-500/15 text-amber-300",
                      timer: "text-amber-300",
                    }
                  : {
                      border: "border-emerald-500/40",
                      badge: "bg-emerald-500/15 text-emerald-400",
                      timer: "text-emerald-400",
                    };
            const step = kdsAdvance(order);
            const channel = order.channel ?? "cardapio";
            const destination =
              order.mode === "mesa"
                ? `Mesa ${order.tableNumber ?? "—"}`
                : order.mode === "entrega"
                  ? "Entrega"
                  : "Retirada";

            return (
              <article
                key={order.id}
                className={`flex min-w-0 flex-col rounded-2xl border-2 bg-panel p-4 sm:p-5 ${urgency.border} ${
                  order.status === "novo" ? "shadow-[0_0_0_3px_rgba(255,122,26,0.25)]" : ""
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-2xl font-black leading-tight">{order.code}</p>
                    <p className="mt-0.5 text-sm font-bold text-sand">
                      {CHANNEL_LABEL[channel]} · {destination}
                      {order.customerName ? ` · ${order.customerName}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`text-xl font-black leading-tight ${urgency.timer}`}>
                      {scheduledFuture
                        ? `para ${timeLabel(order.scheduledFor!)}`
                        : elapsedLabel(minutes)}
                    </p>
                    <p className="text-xs font-semibold text-sand">
                      {scheduledFuture
                        ? `agendado · faltam ${Math.max(1, Math.ceil((+new Date(order.scheduledFor!) - now) / 60_000))} min`
                        : `entrou às ${timeLabel(order.createdAt)}`}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide ${urgency.badge} ${
                      order.status === "novo" ? "animate-pulse" : ""
                    }`}
                  >
                    {order.status === "novo" ? "● Novo — aceitar" : STATUS_LABEL[order.status]}
                  </span>
                  {scheduledFuture && (
                    <span className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-sky-300">
                      🕐 Agendado p/ {timeLabel(order.scheduledFor!)}
                    </span>
                  )}
                  {order.mode === "mesa" && (
                    <span className="rounded-full bg-brasa/15 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-brasa2">
                      Mesa {order.tableNumber ?? "—"}
                    </span>
                  )}
                  {order.demo && (
                    <span className="rounded-full border border-cream/20 px-3 py-1 text-xs font-bold text-sand">
                      demo
                    </span>
                  )}
                </div>

                <ul className="mt-4 flex-1 space-y-3">
                  {order.items.map((item, idx) => (
                    <li key={`${item.productId}-${idx}`} className="min-w-0">
                      <p className="text-lg font-extrabold leading-snug">
                        <span className="mr-1 text-brasa2">{item.qty}×</span>
                        <span className="break-words">{item.name}</span>
                      </p>
                      {item.point && (
                        <p className="ml-7 text-base font-bold text-amber-300">
                          Ponto da carne: {item.point}
                        </p>
                      )}
                      {item.extras.length > 0 && (
                        <p className="ml-7 break-words text-base font-semibold text-sand">
                          + {item.extras.map((e) => e.name).join(", ")}
                        </p>
                      )}
                      {item.obs && (
                        <p className="ml-7 break-words rounded-lg bg-amber-500/10 px-2 py-1 text-base font-bold text-amber-200">
                          ⚠️ {item.obs}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>

                {order.obs && (
                  <p className="mt-4 break-words rounded-xl bg-amber-500/10 px-3 py-2 font-bold text-amber-200">
                    ⚠️ Obs. do cliente: {order.obs}
                  </p>
                )}

                {step && (
                  <button
                    type="button"
                    onClick={() => advance(order)}
                    className="mt-4 w-full rounded-full bg-brasa px-5 py-4 text-lg font-black text-[#1c1005] transition hover:bg-brasa2 active:scale-[0.99]"
                  >
                    {step.label}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      <p className="text-xs text-sand">
        Verde: até 10 min · âmbar: 10 a 20 min · vermelho: mais de 20 min. Pedidos agendados
        ficam em azul até o horário combinado.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. PDV — balcão / telefone / mesa                                   */
/* ------------------------------------------------------------------ */

type PdvChannel = Extract<OrderChannel, "balcao" | "telefone" | "mesa">;

const PDV_CHANNELS: { id: PdvChannel; label: string; hint: string }[] = [
  { id: "balcao", label: "🧾 Balcão", hint: "cliente retira no balcão" },
  { id: "telefone", label: "📞 Telefone", hint: "pedido anotado por telefone" },
  { id: "mesa", label: "🍽️ Mesa", hint: "consumo no salão" },
];

export function Pdv({ toast }: { toast: Toast }) {
  const { state, placeOrder } = useStore();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("todas");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [channel, setChannel] = useState<PdvChannel>("balcao");
  const [tableNumber, setTableNumber] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [payment, setPayment] = useState<Order["payment"]>("pix");
  const [changeFor, setChangeFor] = useState("");
  const [obs, setObs] = useState("");
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(
    () => state.categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
    [state.categories],
  );
  const categoryName = useCallback(
    (id: string) => state.categories.find((c) => c.id === id)?.name ?? "",
    [state.categories],
  );

  const products = useMemo(() => {
    const term = normalize(search.trim());
    return state.products
      .filter((p) => p.active)
      .filter((p) => categoryId === "todas" || p.categoryId === categoryId)
      .filter((p) => !term || normalize(p.name).includes(term))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [state.products, categoryId, search]);

  const selected = useMemo(
    () =>
      Object.entries(cart)
        .map(([productId, qty]) => ({
          product: state.products.find((p) => p.id === productId),
          qty,
        }))
        .filter(
          (line): line is { product: NonNullable<typeof line.product>; qty: number } =>
            line.product != null && line.qty > 0,
        ),
    [cart, state.products],
  );
  const total = selected.reduce((sum, line) => sum + productPrice(line.product) * line.qty, 0);
  const itemCount = selected.reduce((sum, line) => sum + line.qty, 0);
  const changeValue = parseAmount(changeFor);
  const changeDue =
    payment === "dinheiro" && changeValue != null && changeValue > total
      ? changeValue - total
      : null;

  const setQty = (productId: string, qty: number) => {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    if (qty > product.stock) {
      setError(
        product.stock <= 0
          ? `${product.name} está esgotado no estoque.`
          : `Só há ${product.stock} un. de ${product.name} no estoque.`,
      );
      return;
    }
    setError(null);
    setCart((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[productId];
      else next[productId] = qty;
      return next;
    });
  };

  const launch = () => {
    if (selected.length === 0) {
      setError("Adicione pelo menos um item para lançar o pedido.");
      return;
    }
    const overStock = selected.find((line) => line.qty > line.product.stock);
    if (overStock) {
      setError(
        `Estoque insuficiente: ${overStock.product.name} tem ${overStock.product.stock} un. e você pediu ${overStock.qty}.`,
      );
      return;
    }
    const table = Number(tableNumber);
    if (channel === "mesa" && (!Number.isInteger(table) || table < 1)) {
      setError("Informe o número da mesa para lançar o pedido.");
      return;
    }
    const phoneDigits = phone.replace(/\D/g, "");
    if (channel === "telefone" && phoneDigits.length < 10) {
      setError("Pedido por telefone precisa de um telefone válido (com DDD) para avisar o cliente.");
      return;
    }
    if (!state.settings.payments[payment]) {
      setError(
        `${PAYMENT_LABEL[payment]} está desligado nas configurações da loja. Escolha outra forma de pagamento.`,
      );
      return;
    }
    if (payment === "dinheiro" && changeFor.trim() && (changeValue == null || changeValue < total)) {
      setError(`O troco precisa ser para um valor igual ou maior que o total (${money(total)}).`);
      return;
    }

    const customerName =
      name.trim() ||
      (channel === "mesa" ? `Mesa ${table}` : channel === "telefone" ? "Cliente (telefone)" : "Balcão");
    const order = placeOrder({
      customerName,
      phone: phone.trim(),
      mode: channel === "mesa" ? "mesa" : "retirada",
      payment,
      changeFor: payment === "dinheiro" && changeValue != null ? changeValue : undefined,
      obs: obs.trim() || undefined,
      items: selected.map((line) => ({
        productId: line.product.id,
        name: line.product.name,
        unitPrice: productPrice(line.product),
        cost: line.product.cost,
        qty: line.qty,
        extras: [],
      })),
      subtotal: Math.round(total * 100) / 100,
      discount: 0,
      fee: 0,
      total: Math.round(total * 100) / 100,
      channel,
      origin: { label: CHANNEL_LABEL[channel] },
      tableNumber: channel === "mesa" ? table : undefined,
    });

    toast(`✅ Pedido ${order.code} lançado (${money(order.total)}) — já está na cozinha.`);
    setCart({});
    setName("");
    setPhone("");
    setTableNumber("");
    setChangeFor("");
    setObs("");
    setError(null);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="🧾 Balcão / telefone (PDV)"
        hint="Lançamento rápido de pedidos do balcão, do telefone e das mesas. Ao lançar, o pedido entra na fila da cozinha e baixa o estoque."
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Produtos */}
        <section className={`${cardCls} min-w-0`}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Canal do pedido">
            {PDV_CHANNELS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setChannel(c.id)}
                aria-pressed={channel === c.id}
                title={c.hint}
                className={`rounded-full border px-4 py-2 font-extrabold transition ${
                  channel === c.id
                    ? "border-brasa bg-brasa text-[#1c1005]"
                    : "border-cream/20 text-sand hover:border-brasa hover:text-cream"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="mt-4">
            <Field label="Buscar produto">
              <input
                className={inputCls}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ex.: smash, fritas, refrigerante…"
                type="search"
              />
            </Field>
          </div>

          <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {[{ id: "todas", name: "Todas" }, ...categories].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryId(c.id)}
                aria-pressed={categoryId === c.id}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-bold transition ${
                  categoryId === c.id
                    ? "border-brasa bg-brasa/15 text-brasa2"
                    : "border-cream/15 text-sand hover:border-brasa hover:text-cream"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {products.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Nenhum produto encontrado"
                hint="Tente outra busca ou categoria. Produtos desativados não aparecem no PDV."
              />
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-cream/10">
              {products.map((product) => {
                const qty = cart[product.id] ?? 0;
                const price = productPrice(product);
                const soldOut = product.stock <= 0;
                return (
                  <li key={product.id} className="flex min-w-0 items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-extrabold leading-snug">{product.name}</p>
                      <p className="text-sm text-sand">
                        {categoryName(product.categoryId)} ·{" "}
                        {soldOut ? (
                          <span className="font-bold text-red-400">esgotado</span>
                        ) : (
                          <>
                            estoque: {product.stock} un.
                            {product.stock <= product.minStock && (
                              <span className="font-bold text-amber-300"> (acabando)</span>
                            )}
                          </>
                        )}
                      </p>
                      <p className="mt-0.5 font-black text-brasa2">
                        {money(price)}
                        {price < product.price && (
                          <span className="ml-2 text-sm font-semibold text-sand line-through">
                            {money(product.price)}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Tirar um ${product.name}`}
                        disabled={qty === 0}
                        onClick={() => setQty(product.id, qty - 1)}
                        className="grid h-11 w-11 place-items-center rounded-full border border-cream/25 text-xl font-black transition enabled:hover:border-brasa enabled:hover:text-brasa2 disabled:opacity-30"
                      >
                        −
                      </button>
                      <span className="w-7 text-center text-lg font-black" aria-live="polite">
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Adicionar um ${product.name}`}
                        disabled={soldOut}
                        onClick={() => setQty(product.id, qty + 1)}
                        className="grid h-11 w-11 place-items-center rounded-full bg-brasa text-xl font-black text-[#1c1005] transition enabled:hover:bg-brasa2 disabled:opacity-30"
                      >
                        +
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Resumo / lançamento */}
        <section className={`${cardCls} min-w-0 lg:sticky lg:top-4`}>
          <h4 className="text-lg font-black">
            Resumo do lançamento
            {itemCount > 0 && (
              <span className="ml-2 rounded-full bg-brasa/15 px-2.5 py-0.5 text-sm font-extrabold text-brasa2">
                {itemCount} {itemCount === 1 ? "item" : "itens"}
              </span>
            )}
          </h4>

          {selected.length === 0 ? (
            <p className="mt-3 text-sm text-sand">
              Toque no <strong className="text-cream">+</strong> dos produtos ao lado para montar o
              pedido.
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-sm">
              {selected.map((line) => (
                <li key={line.product.id} className="flex min-w-0 justify-between gap-3">
                  <span className="min-w-0 break-words font-semibold">
                    {line.qty}× {line.product.name}
                  </span>
                  <span className="shrink-0 font-bold">
                    {money(productPrice(line.product) * line.qty)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 space-y-4 border-t border-cream/10 pt-4">
            {channel === "mesa" && (
              <Field label="Número da mesa *">
                <input
                  className={inputCls}
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value.replace(/\D/g, ""))}
                  inputMode="numeric"
                  placeholder="Ex.: 7"
                />
              </Field>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <Field label="Nome do cliente (opcional)">
                <input
                  className={inputCls}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={channel === "mesa" ? "Ex.: família da mesa" : "Ex.: Maria"}
                />
              </Field>
              <Field
                label={channel === "telefone" ? "Telefone (com DDD) *" : "Telefone (opcional)"}
              >
                <input
                  className={inputCls}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  placeholder="(44) 99999-0000"
                />
              </Field>
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-semibold text-sand">
                Forma de pagamento
              </span>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(PAYMENT_LABEL) as Order["payment"][]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPayment(p)}
                    aria-pressed={payment === p}
                    disabled={!state.settings.payments[p]}
                    title={
                      state.settings.payments[p]
                        ? undefined
                        : "Desligado nas configurações da loja"
                    }
                    className={`rounded-full border px-4 py-2 font-extrabold transition disabled:cursor-not-allowed disabled:opacity-35 ${
                      payment === p
                        ? "border-brasa bg-brasa text-[#1c1005]"
                        : "border-cream/20 text-sand hover:border-brasa hover:text-cream"
                    }`}
                  >
                    {PAYMENT_LABEL[p]}
                  </button>
                ))}
              </div>
            </div>

            {payment === "dinheiro" && (
              <Field label="Troco para (opcional)">
                <input
                  className={inputCls}
                  value={changeFor}
                  onChange={(e) => setChangeFor(e.target.value)}
                  inputMode="decimal"
                  placeholder="Ex.: 100,00"
                />
              </Field>
            )}
            {changeDue != null && (
              <p className="rounded-xl bg-emerald-500/10 px-3 py-2 font-bold text-emerald-300">
                Troco a devolver: {money(changeDue)}
              </p>
            )}

            <Field label="Observação para a cozinha (opcional)">
              <input
                className={inputCls}
                value={obs}
                onChange={(e) => setObs(e.target.value)}
                placeholder="Ex.: sem cebola, ponto bem passado…"
              />
            </Field>
          </div>

          <div className="mt-4 space-y-1 border-t border-cream/10 pt-4 text-sm">
            <p className="flex justify-between text-sand">
              <span>Taxa de entrega</span>
              <span className="font-bold text-cream">{money(0)}</span>
            </p>
            <p className="flex items-baseline justify-between">
              <span className="font-bold">Total</span>
              <span className="text-2xl font-black text-brasa2">{money(total)}</span>
            </p>
          </div>

          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 font-bold text-red-300">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={launch}
            className="mt-4 w-full rounded-full bg-brasa px-5 py-4 text-lg font-black text-[#1c1005] transition hover:bg-brasa2 active:scale-[0.99]"
          >
            Lançar pedido{itemCount > 0 ? ` · ${money(total)}` : ""}
          </button>
          <p className="mt-2 text-center text-xs text-sand">
            {channel === "mesa"
              ? "Pedido de mesa, sem taxa de entrega."
              : "Retirada no balcão, sem taxa de entrega."}{" "}
            Adicionais e ponto da carne são anotados na observação.
          </p>
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Entregadores                                                     */
/* ------------------------------------------------------------------ */

interface DriverStats {
  driver: Driver;
  today: number;
  delivered: number;
  inRoute: number;
  feesDelivered: number;
  feesInRoute: number;
  feesTotal: number;
}

export function Drivers({ toast }: { toast: Toast }) {
  const { state, update } = useStore();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stats = useMemo<DriverStats[]>(
    () =>
      state.drivers.map((driver) => {
        const mine = state.orders.filter((o) => o.driverId === driver.id);
        const delivered = mine.filter((o) => o.status === "entregue");
        const inRoute = mine.filter((o) => o.status === "saiu");
        const feesDelivered = delivered.reduce((s, o) => s + o.fee, 0);
        const feesInRoute = inRoute.reduce((s, o) => s + o.fee, 0);
        return {
          driver,
          today: mine.filter(
            (o) => (o.status === "entregue" || o.status === "saiu") && sameDay(o.createdAt),
          ).length,
          delivered: delivered.length,
          inRoute: inRoute.length,
          feesDelivered,
          feesInRoute,
          feesTotal: feesDelivered + feesInRoute,
        };
      }),
    [state.drivers, state.orders],
  );

  const totals = stats.reduce(
    (acc, s) => ({
      today: acc.today + s.today,
      delivered: acc.delivered + s.delivered,
      inRoute: acc.inRoute + s.inRoute,
      fees: acc.fees + s.feesTotal,
    }),
    { today: 0, delivered: 0, inRoute: 0, fees: 0 },
  );

  const addDriver = () => {
    if (!name.trim()) {
      setError("Informe o nome do entregador.");
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (phone.trim() && digits.length < 10) {
      setError("Confira o telefone: precisa ter DDD + número.");
      return;
    }
    update((draft) => {
      draft.drivers.push({
        id: uid(),
        name: name.trim(),
        phone: phone.trim(),
        vehicle: vehicle.trim() || "Moto",
        active: true,
      });
      return draft;
    });
    toast(`🛵 ${name.trim()} entrou para a equipe de entregas.`);
    setName("");
    setPhone("");
    setVehicle("");
    setError(null);
  };

  const toggleActive = (driver: Driver) => {
    update((draft) => {
      const target = draft.drivers.find((d) => d.id === driver.id);
      if (target) target.active = !target.active;
      return draft;
    });
    toast(
      driver.active
        ? `${driver.name} ficou inativo e sai das opções de atribuição.`
        : `${driver.name} está ativo de novo.`,
    );
  };

  const removeDriver = (driver: Driver) => {
    update((draft) => {
      draft.drivers = draft.drivers.filter((d) => d.id !== driver.id);
      return draft;
    });
    setConfirmDeleteId(null);
    toast(`${driver.name} foi removido. Os pedidos antigos continuam no histórico.`);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="🛵 Entregadores"
        hint="Equipe de entrega da loja. A atribuição de cada pedido ao entregador é feita na aba Pedidos; aqui você cadastra a equipe e acompanha entregas e taxas."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatBox
          label="Entregadores ativos"
          value={String(state.drivers.filter((d) => d.active).length)}
          hint={`${state.drivers.length} cadastrados no total`}
        />
        <StatBox label="Entregas de hoje" value={String(totals.today)} hint="entregues + em rota" />
        <StatBox label="Em rota agora" value={String(totals.inRoute)} hint="pedidos a caminho" />
        <StatBox
          label="Taxas acumuladas"
          value={money(totals.fees)}
          hint="entregues + em rota (demo)"
        />
      </div>

      <section className={cardCls}>
        <h4 className="text-lg font-black">Cadastrar entregador</h4>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Nome *">
            <input
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Lucas"
            />
          </Field>
          <Field label="Telefone / WhatsApp">
            <input
              className={inputCls}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              placeholder="(44) 99999-0000"
            />
          </Field>
          <Field label="Veículo">
            <input
              className={inputCls}
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              placeholder="Ex.: Moto CG 160"
            />
          </Field>
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 font-bold text-red-300">
            {error}
          </p>
        )}
        <button type="button" onClick={addDriver} className={`${btnPrimary} mt-4`}>
          + Adicionar entregador
        </button>
      </section>

      {stats.length === 0 ? (
        <EmptyState
          title="Nenhum entregador cadastrado"
          hint="Cadastre a equipe acima para poder atribuir pedidos na aba Pedidos."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {stats.map((s) => (
              <article key={s.driver.id} className={`${cardCls} min-w-0`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-xl font-black">{s.driver.name}</p>
                    <p className="text-sm text-sand">
                      {s.driver.vehicle}
                      {s.driver.phone ? ` · ${formatPhone(s.driver.phone)}` : ""}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide ${
                      s.driver.active
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-cream/10 text-sand"
                    }`}
                  >
                    {s.driver.active ? "● Ativo" : "Inativo"}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-coal px-2 py-3">
                    <dt className="text-xs font-semibold text-sand">Hoje</dt>
                    <dd className="text-xl font-black">{s.today}</dd>
                  </div>
                  <div className="rounded-xl bg-coal px-2 py-3">
                    <dt className="text-xs font-semibold text-sand">Entregues</dt>
                    <dd className="text-xl font-black">{s.delivered}</dd>
                  </div>
                  <div className="rounded-xl bg-coal px-2 py-3">
                    <dt className="text-xs font-semibold text-sand">Em rota</dt>
                    <dd className="text-xl font-black">{s.inRoute}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-sm text-sand">
                  Taxas de entrega:{" "}
                  <strong className="text-cream">{money(s.feesTotal)}</strong>
                  {s.feesInRoute > 0 && (
                    <>
                      {" "}
                      ({money(s.feesDelivered)} entregues + {money(s.feesInRoute)} em rota)
                    </>
                  )}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => toggleActive(s.driver)} className={btnGhost}>
                    {s.driver.active ? "Desativar" : "Ativar"}
                  </button>
                  {confirmDeleteId === s.driver.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => removeDriver(s.driver)}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-red-600 px-5 py-2.5 font-extrabold text-white transition hover:bg-red-500"
                      >
                        Confirmar exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className={btnGhost}
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(s.driver.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-full border border-red-500/40 px-5 py-2.5 font-bold text-red-300 transition hover:border-red-400 hover:text-red-200"
                    >
                      Excluir
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          <section className={`${cardCls} min-w-0`}>
            <h4 className="text-lg font-black">Relatório por entregador</h4>
            <p className="mt-1 text-sm text-sand">
              Pedidos e taxas de entrega de cada entregador. As taxas são as cobradas do cliente
              nos pedidos atribuídos (entregues e em rota).
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead>
                  <tr className="border-b border-cream/15 text-sand">
                    <th className="py-2 pr-3 font-bold">Entregador</th>
                    <th className="py-2 pr-3 text-right font-bold">Hoje</th>
                    <th className="py-2 pr-3 text-right font-bold">Entregues</th>
                    <th className="py-2 pr-3 text-right font-bold">Em rota</th>
                    <th className="py-2 pr-3 text-right font-bold">Taxas entregues</th>
                    <th className="py-2 pr-3 text-right font-bold">Taxas em rota</th>
                    <th className="py-2 text-right font-bold">Total de taxas</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.map((s) => (
                    <tr key={s.driver.id} className="border-b border-cream/10">
                      <td className="py-2.5 pr-3 font-bold">
                        {s.driver.name}
                        {!s.driver.active && (
                          <span className="ml-2 text-xs font-semibold text-sand">(inativo)</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right">{s.today}</td>
                      <td className="py-2.5 pr-3 text-right">{s.delivered}</td>
                      <td className="py-2.5 pr-3 text-right">{s.inRoute}</td>
                      <td className="py-2.5 pr-3 text-right">{money(s.feesDelivered)}</td>
                      <td className="py-2.5 pr-3 text-right">{money(s.feesInRoute)}</td>
                      <td className="py-2.5 text-right font-black text-brasa2">
                        {money(s.feesTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-black">
                    <td className="py-2.5 pr-3">Total da equipe</td>
                    <td className="py-2.5 pr-3 text-right">{totals.today}</td>
                    <td className="py-2.5 pr-3 text-right">{totals.delivered}</td>
                    <td className="py-2.5 pr-3 text-right">{totals.inRoute}</td>
                    <td className="py-2.5 pr-3 text-right" colSpan={2}>
                      —
                    </td>
                    <td className="py-2.5 text-right text-brasa2">{money(totals.fees)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Caixa do turno                                                   */
/* ------------------------------------------------------------------ */

const movementTotals = (session: CashSession) => ({
  suprimentos: session.movements
    .filter((m) => m.type === "suprimento")
    .reduce((s, m) => s + m.amount, 0),
  sangrias: session.movements
    .filter((m) => m.type === "sangria")
    .reduce((s, m) => s + m.amount, 0),
});

export function CashRegister({ toast }: { toast: Toast }) {
  const { state, update } = useStore();
  const [openingInput, setOpeningInput] = useState("");
  const [movementType, setMovementType] = useState<"sangria" | "suprimento">("suprimento");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementReason, setMovementReason] = useState("");
  const [closingNote, setClosingNote] = useState("");
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openSession = useMemo(
    () =>
      state.cashSessions
        .filter((s) => !s.closedAt)
        .sort((a, b) => +new Date(b.openedAt) - +new Date(a.openedAt))[0] ?? null,
    [state.cashSessions],
  );
  const closedSessions = useMemo(
    () =>
      state.cashSessions
        .filter((s) => s.closedAt)
        .sort((a, b) => +new Date(b.closedAt!) - +new Date(a.closedAt!)),
    [state.cashSessions],
  );

  // Vendas válidas de hoje (cancelados fora), por forma de pagamento.
  const todayValid = useMemo(
    () => state.orders.filter((o) => o.status !== "cancelado" && sameDay(o.createdAt)),
    [state.orders],
  );
  const byPayment = (Object.keys(PAYMENT_LABEL) as Order["payment"][]).map((payment) => {
    const orders = todayValid.filter((o) => o.payment === payment);
    return {
      payment,
      count: orders.length,
      total: orders.reduce((s, o) => s + o.total, 0),
    };
  });
  const todayTotal = todayValid.reduce((s, o) => s + o.total, 0);
  const cashSalesToday = byPayment.find((p) => p.payment === "dinheiro")?.total ?? 0;

  const openTotals = openSession ? movementTotals(openSession) : null;
  const expectedCash = openSession
    ? openSession.openingAmount +
      (openTotals?.suprimentos ?? 0) -
      (openTotals?.sangrias ?? 0) +
      cashSalesToday
    : 0;

  /** Dinheiro esperado de uma sessão encerrada, com as vendas em dinheiro do dia da abertura. */
  const expectedForClosed = (session: CashSession) => {
    const totals = movementTotals(session);
    const cashThatDay = state.orders
      .filter(
        (o) =>
          o.status !== "cancelado" &&
          o.payment === "dinheiro" &&
          sameDay(o.createdAt, new Date(session.openedAt)),
      )
      .reduce((s, o) => s + o.total, 0);
    return session.openingAmount + totals.suprimentos - totals.sangrias + cashThatDay;
  };

  const openCash = () => {
    const amount = parseAmount(openingInput);
    if (amount == null || amount < 0) {
      setError("Informe o valor inicial do caixa (pode ser 0,00 se começar sem troco).");
      return;
    }
    update((draft) => {
      draft.cashSessions.unshift({
        id: uid(),
        openedAt: new Date().toISOString(),
        openingAmount: amount,
        movements: [],
      });
      return draft;
    });
    setOpeningInput("");
    setError(null);
    toast(`💰 Caixa aberto com ${money(amount)} de troco inicial.`);
  };

  const addMovement = () => {
    if (!openSession) return;
    const amount = parseAmount(movementAmount);
    if (amount == null || amount <= 0) {
      setError("Informe um valor maior que zero para o movimento.");
      return;
    }
    if (!movementReason.trim()) {
      setError("Descreva o motivo (ex.: troco extra, depósito no banco).");
      return;
    }
    if (movementType === "sangria" && amount > expectedCash) {
      setError(
        `A sangria de ${money(amount)} é maior que o dinheiro esperado em caixa (${money(expectedCash)}). Confira o valor.`,
      );
      return;
    }
    const sessionId = openSession.id;
    update((draft) => {
      const session = draft.cashSessions.find((s) => s.id === sessionId);
      if (session && !session.closedAt) {
        session.movements.push({
          id: uid(),
          type: movementType,
          amount,
          reason: movementReason.trim(),
          at: new Date().toISOString(),
        });
      }
      return draft;
    });
    toast(
      movementType === "sangria"
        ? `Sangria de ${money(amount)} registrada.`
        : `Suprimento de ${money(amount)} registrado.`,
    );
    setMovementAmount("");
    setMovementReason("");
    setError(null);
  };

  const closeCash = () => {
    if (!openSession) return;
    const sessionId = openSession.id;
    const expected = expectedCash;
    update((draft) => {
      const session = draft.cashSessions.find((s) => s.id === sessionId);
      if (session && !session.closedAt) {
        session.closedAt = new Date().toISOString();
        session.closingNote = closingNote.trim() || undefined;
      }
      return draft;
    });
    setClosingNote("");
    setConfirmingClose(false);
    setError(null);
    toast(`🔒 Caixa fechado. Dinheiro esperado na gaveta: ${money(expected)}.`);
  };

  const salesSummary = (
    <section className={`${cardCls} min-w-0`}>
      <h4 className="text-lg font-black">Vendas de hoje por forma de pagamento</h4>
      <p className="mt-1 text-sm text-sand">
        Pedidos válidos de hoje (cancelados não entram), em todos os canais.
      </p>
      <ul className="mt-3 divide-y divide-cream/10">
        {byPayment.map((row) => (
          <li key={row.payment} className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="font-bold">
              {PAYMENT_LABEL[row.payment]}
              <span className="ml-2 text-sm font-semibold text-sand">
                {row.count} {row.count === 1 ? "pedido" : "pedidos"}
              </span>
            </span>
            <span className="font-black">{money(row.total)}</span>
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between border-t border-cream/15 pt-3">
        <span className="font-bold">
          Total do dia
          <span className="ml-2 text-sm font-semibold text-sand">
            {todayValid.length} {todayValid.length === 1 ? "pedido válido" : "pedidos válidos"}
          </span>
        </span>
        <span className="text-xl font-black text-brasa2">{money(todayTotal)}</span>
      </p>
    </section>
  );

  return (
    <div className="space-y-5">
      <SectionHeader
        title="💰 Caixa do turno"
        hint="Abertura, sangrias, suprimentos e fechamento do caixa. O dinheiro esperado é calculado a partir das vendas em dinheiro de hoje."
      >
        <span
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-extrabold ${
            openSession
              ? "bg-emerald-500/15 text-emerald-400"
              : "bg-cream/10 text-sand"
          }`}
        >
          {openSession ? "● Caixa aberto" : "Caixa fechado"}
        </span>
      </SectionHeader>

      {error && (
        <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 font-bold text-red-300">
          {error}
        </p>
      )}

      {!openSession ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          <section className={`${cardCls} min-w-0`}>
            <h4 className="text-lg font-black">Abrir o caixa</h4>
            <p className="mt-1 text-sm text-sand">
              Conte o troco que já está na gaveta e informe o valor inicial do turno.
            </p>
            <div className="mt-4">
              <Field label="Valor inicial (troco na gaveta)">
                <input
                  className={inputCls}
                  value={openingInput}
                  onChange={(e) => setOpeningInput(e.target.value)}
                  inputMode="decimal"
                  placeholder="Ex.: 150,00"
                />
              </Field>
            </div>
            <button type="button" onClick={openCash} className={`${btnPrimary} mt-4`}>
              Abrir caixa
            </button>
          </section>
          {salesSummary}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatBox
              label="Abertura"
              value={money(openSession.openingAmount)}
              hint={dateTimeLabel(openSession.openedAt)}
            />
            <StatBox
              label="Suprimentos"
              value={money(openTotals?.suprimentos ?? 0)}
              hint="dinheiro que entrou na gaveta"
            />
            <StatBox
              label="Sangrias"
              value={money(openTotals?.sangrias ?? 0)}
              hint="dinheiro retirado da gaveta"
            />
            <StatBox
              label="Dinheiro esperado"
              value={money(expectedCash)}
              hint="na gaveta agora (calculado)"
            />
          </div>

          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
            <section className={`${cardCls} min-w-0`}>
              <h4 className="text-lg font-black">Movimentos do turno</h4>
              <p className="mt-1 text-sm text-sand">
                Caixa aberto em {dateTimeLabel(openSession.openedAt)}
                {openSession.demo ? " (sessão de demonstração)" : ""}.
              </p>

              {openSession.movements.length === 0 ? (
                <p className="mt-3 text-sm text-sand">
                  Nenhuma sangria ou suprimento ainda neste turno.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-cream/10">
                  {[...openSession.movements]
                    .sort((a, b) => +new Date(a.at) - +new Date(b.at))
                    .map((m) => (
                      <li key={m.id} className="flex min-w-0 items-baseline justify-between gap-3 py-2.5">
                        <span className="min-w-0">
                          <span
                            className={`mr-2 rounded-full px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide ${
                              m.type === "sangria"
                                ? "bg-red-500/15 text-red-300"
                                : "bg-emerald-500/15 text-emerald-300"
                            }`}
                          >
                            {m.type}
                          </span>
                          <span className="break-words font-semibold">{m.reason}</span>
                          <span className="block text-xs text-sand">{timeLabel(m.at)}</span>
                        </span>
                        <span
                          className={`shrink-0 font-black ${
                            m.type === "sangria" ? "text-red-300" : "text-emerald-300"
                          }`}
                        >
                          {m.type === "sangria" ? "−" : "+"} {money(m.amount)}
                        </span>
                      </li>
                    ))}
                </ul>
              )}

              <div className="mt-4 border-t border-cream/10 pt-4">
                <span className="mb-1.5 block text-sm font-semibold text-sand">
                  Registrar movimento
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "suprimento", label: "＋ Suprimento (entra)" },
                      { id: "sangria", label: "− Sangria (sai)" },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setMovementType(option.id)}
                      aria-pressed={movementType === option.id}
                      className={`rounded-full border px-4 py-2 font-extrabold transition ${
                        movementType === option.id
                          ? "border-brasa bg-brasa text-[#1c1005]"
                          : "border-cream/20 text-sand hover:border-brasa hover:text-cream"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
                  <Field label="Valor">
                    <input
                      className={inputCls}
                      value={movementAmount}
                      onChange={(e) => setMovementAmount(e.target.value)}
                      inputMode="decimal"
                      placeholder="Ex.: 50,00"
                    />
                  </Field>
                  <Field label="Motivo">
                    <input
                      className={inputCls}
                      value={movementReason}
                      onChange={(e) => setMovementReason(e.target.value)}
                      placeholder={
                        movementType === "sangria"
                          ? "Ex.: depósito parcial no banco"
                          : "Ex.: troco extra para o turno"
                      }
                    />
                  </Field>
                </div>
                <button type="button" onClick={addMovement} className={`${btnPrimary} mt-4`}>
                  Registrar {movementType}
                </button>
              </div>
            </section>

            <div className="min-w-0 space-y-5">
              {salesSummary}

              <section className={`${cardCls} min-w-0`}>
                <h4 className="text-lg font-black">Conferência da gaveta</h4>
                <ul className="mt-3 space-y-1.5 text-sm">
                  <li className="flex justify-between gap-3">
                    <span className="text-sand">Abertura (troco inicial)</span>
                    <span className="font-bold">{money(openSession.openingAmount)}</span>
                  </li>
                  <li className="flex justify-between gap-3">
                    <span className="text-sand">+ Suprimentos</span>
                    <span className="font-bold">{money(openTotals?.suprimentos ?? 0)}</span>
                  </li>
                  <li className="flex justify-between gap-3">
                    <span className="text-sand">− Sangrias</span>
                    <span className="font-bold">{money(openTotals?.sangrias ?? 0)}</span>
                  </li>
                  <li className="flex justify-between gap-3">
                    <span className="text-sand">+ Vendas em dinheiro de hoje</span>
                    <span className="font-bold">{money(cashSalesToday)}</span>
                  </li>
                  <li className="flex items-baseline justify-between gap-3 border-t border-cream/15 pt-2">
                    <span className="font-bold">Dinheiro esperado em caixa</span>
                    <span className="text-xl font-black text-brasa2">{money(expectedCash)}</span>
                  </li>
                </ul>
                <p className="mt-2 text-xs text-sand">
                  Pix e cartão não entram na gaveta — ficam só no resumo de vendas acima.
                </p>

                {!confirmingClose ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingClose(true)}
                    className="mt-4 w-full rounded-full border border-red-500/50 px-5 py-3 font-extrabold text-red-300 transition hover:border-red-400 hover:text-red-200"
                  >
                    Fechar caixa
                  </button>
                ) : (
                  <div className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/5 p-4">
                    <p className="font-black">Resumo final do turno</p>
                    <ul className="mt-2 space-y-1 text-sm">
                      <li className="flex justify-between gap-3">
                        <span className="text-sand">Vendas válidas de hoje</span>
                        <span className="font-bold">
                          {money(todayTotal)} ({todayValid.length}{" "}
                          {todayValid.length === 1 ? "pedido" : "pedidos"})
                        </span>
                      </li>
                      <li className="flex justify-between gap-3">
                        <span className="text-sand">Dinheiro esperado na gaveta</span>
                        <span className="font-black text-brasa2">{money(expectedCash)}</span>
                      </li>
                    </ul>
                    <p className="mt-2 text-sm text-sand">
                      Conte a gaveta e confira com o valor esperado antes de confirmar.
                    </p>
                    <div className="mt-3">
                      <Field label="Observação do fechamento (opcional)">
                        <input
                          className={inputCls}
                          value={closingNote}
                          onChange={(e) => setClosingNote(e.target.value)}
                          placeholder="Ex.: gaveta conferida, sem diferença"
                        />
                      </Field>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={closeCash}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-red-600 px-5 py-2.5 font-extrabold text-white transition hover:bg-red-500"
                      >
                        Confirmar fechamento
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingClose(false)}
                        className={btnGhost}
                      >
                        Voltar
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      )}

      <section className={`${cardCls} min-w-0`}>
        <h4 className="text-lg font-black">Histórico de caixas fechados</h4>
        {closedSessions.length === 0 ? (
          <p className="mt-2 text-sm text-sand">
            Nenhum caixa fechado ainda. Ao fechar o turno, a sessão aparece aqui com o resumo.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-cream/10">
            {closedSessions.map((session) => {
              const totals = movementTotals(session);
              return (
                <li key={session.id} className="min-w-0 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-bold">
                      {dateTimeLabel(session.openedAt)} → {dateTimeLabel(session.closedAt!)}
                      {session.demo && (
                        <span className="ml-2 rounded-full border border-cream/20 px-2 py-0.5 text-xs font-bold text-sand">
                          demo
                        </span>
                      )}
                    </p>
                    <p className="font-black text-brasa2">
                      esperado: {money(expectedForClosed(session))}
                    </p>
                  </div>
                  <p className="mt-1 text-sm text-sand">
                    Abertura {money(session.openingAmount)} · suprimentos{" "}
                    {money(totals.suprimentos)} · sangrias {money(totals.sangrias)} ·{" "}
                    {session.movements.length}{" "}
                    {session.movements.length === 1 ? "movimento" : "movimentos"}
                  </p>
                  {session.closingNote && (
                    <p className="mt-1 break-words text-sm font-semibold">
                      Obs.: {session.closingNote}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
