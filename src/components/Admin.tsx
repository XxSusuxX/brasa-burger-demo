"use client";

import React, { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import type { Coupon, Order, OrderChannel, OrderStatus, Product, Zone } from "@/lib/types";
import {
  BADGE_LABEL,
  CHANNEL_LABEL,
  STATUS_FLOW,
  STATUS_LABEL,
  isStoreOpen,
  money,
  orderCost,
  productMargin,
  productPrice,
  uid,
} from "@/lib/types";
import { Marketing } from "./AdminMarketing";
import { CashRegister, Drivers, Kds, Pdv } from "./AdminOps";
import { EmptyState, Field, Modal, btnGhost, btnPrimary, cardCls, inputCls } from "./ui";

const SECTIONS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "pedidos", label: "Pedidos" },
  { id: "cozinha", label: "🍳 Cozinha (KDS)" },
  { id: "pdv", label: "PDV balcão" },
  { id: "marketing", label: "📣 Marketing" },
  { id: "produtos", label: "Produtos" },
  { id: "categorias", label: "Categorias" },
  { id: "estoque", label: "Estoque" },
  { id: "cupons", label: "Cupons" },
  { id: "zonas", label: "Entrega" },
  { id: "entregadores", label: "Entregadores" },
  { id: "clientes", label: "Clientes" },
  { id: "caixa", label: "Caixa" },
  { id: "relatorios", label: "Relatórios" },
  { id: "config", label: "Configurações" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

const sameDay = (iso: string, ref = new Date()) => {
  const d = new Date(iso);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
};
const validOrders = (orders: Order[]) => orders.filter((o) => o.status !== "cancelado");

export default function Admin({ toast }: { toast: (msg: string) => void }) {
  const [section, setSection] = useState<SectionId>("dashboard");
  const { state } = useStore();
  const pending = state.orders.filter((o) => o.status === "novo").length;
  const lowStock = state.products.filter((p) => p.active && p.stock <= p.minStock).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold tracking-[0.22em] text-brasa">
            ÁREA DO LOJISTA · DEMONSTRAÇÃO
          </p>
          <h2 className="mt-1 text-3xl font-black">Painel Brasa Burger</h2>
          <p className="mt-1 max-w-2xl text-sm text-sand">
            Acesso liberado para demonstração, com dados fictícios salvos só no
            seu navegador. Numa loja real, esta área teria login protegido e
            autorização no servidor.
          </p>
        </div>
        <span
          className={`rounded-full px-4 py-2 text-sm font-extrabold ${
            isStoreOpen(state.settings)
              ? "bg-emerald-500/15 text-emerald-400"
              : "bg-red-500/15 text-red-400"
          }`}
        >
          {isStoreOpen(state.settings) ? "● Loja aberta" : "● Loja fechada"}
        </span>
      </div>

      <div className="mt-6 flex flex-col gap-6 lg:flex-row">
        <nav
          aria-label="Seções do painel"
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:w-52 lg:shrink-0 lg:flex-col lg:overflow-visible lg:px-0"
        >
          {SECTIONS.map((s) => {
            const badge =
              s.id === "pedidos" && pending > 0
                ? pending
                : s.id === "estoque" && lowStock > 0
                  ? lowStock
                  : null;
            return (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                className={`flex shrink-0 items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left font-bold transition lg:w-full ${
                  section === s.id
                    ? "border-brasa bg-brasa text-[#1c1005]"
                    : "border-cream/10 bg-panel text-sand hover:border-brasa hover:text-cream"
                }`}
              >
                {s.label}
                {badge != null && (
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-extrabold text-white">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 flex-1">
          {section === "dashboard" && <Dashboard go={setSection} />}
          {section === "pedidos" && <Orders toast={toast} />}
          {section === "cozinha" && <Kds toast={toast} />}
          {section === "pdv" && <Pdv toast={toast} />}
          {section === "marketing" && <Marketing toast={toast} />}
          {section === "produtos" && <Products toast={toast} />}
          {section === "categorias" && <Categories toast={toast} />}
          {section === "estoque" && <Stock toast={toast} />}
          {section === "cupons" && <Coupons toast={toast} />}
          {section === "zonas" && <Zones toast={toast} />}
          {section === "entregadores" && <Drivers toast={toast} />}
          {section === "clientes" && <Customers />}
          {section === "caixa" && <CashRegister toast={toast} />}
          {section === "relatorios" && <Reports toast={toast} />}
          {section === "config" && <SettingsSection toast={toast} />}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={cardCls}>
      <p className="text-sm font-semibold text-sand">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-sand">{hint}</p>}
    </div>
  );
}

function Dashboard({ go }: { go: (s: SectionId) => void }) {
  const { state } = useStore();
  const today = validOrders(state.orders).filter((o) => sameDay(o.createdAt));
  const revenue = today.reduce((s, o) => s + o.total, 0);
  const pending = state.orders.filter((o) => o.status === "novo");
  const alerts = state.products.filter((p) => p.active && p.stock <= p.minStock);
  const cmvToday = today.reduce((sum, o) => sum + orderCost(o), 0);
  const marginToday = revenue > 0 ? ((revenue - cmvToday) / revenue) * 100 : 0;
  const rated = state.orders.filter((o) => o.rating);
  const avgRating = rated.length
    ? rated.reduce((sum, o) => sum + (o.rating?.stars ?? 0), 0) / rated.length
    : 0;
  const lowMargin = state.products.filter((p) => {
    const m = productMargin(p);
    return p.active && m != null && m < 40;
  });

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const ref = new Date();
      ref.setDate(ref.getDate() - (6 - i));
      const total = validOrders(state.orders)
        .filter((o) => sameDay(o.createdAt, ref))
        .reduce((s, o) => s + o.total, 0);
      return {
        label: ref.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
        total,
      };
    });
  }, [state.orders]);
  const maxDay = Math.max(1, ...days.map((d) => d.total));

  const top = useMemo(() => {
    const map = new Map<string, number>();
    for (const order of validOrders(state.orders))
      for (const item of order.items) map.set(item.name, (map.get(item.name) ?? 0) + item.qty);
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [state.orders]);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Pedidos de hoje" value={String(today.length)} hint="Sem contar cancelados" />
        <Stat label="Faturamento de hoje" value={money(revenue)} />
        <Stat
          label="Ticket médio de hoje"
          value={today.length ? money(revenue / today.length) : money(0)}
        />
        <Stat label="Aguardando confirmação" value={String(pending.length)} hint="Pedidos novos" />
        <Stat label="CMV de hoje" value={money(cmvToday)} hint={`Margem bruta de ${marginToday.toFixed(0)}% sobre a venda`} />
        <Stat
          label="Avaliação média"
          value={rated.length ? `⭐ ${avgRating.toFixed(1)}` : "—"}
          hint={rated.length ? `${rated.length} avaliações de clientes` : "Sem avaliações ainda"}
        />
        <Stat
          label="Produtos com margem baixa"
          value={String(lowMargin.length)}
          hint={lowMargin.length ? lowMargin.map((p) => p.name).join(", ") : "Margem abaixo de 40%"}
        />
        <Stat
          label="Carrinhos abandonados"
          value={String(state.abandonedCarts.length)}
          hint="Recupere na aba Marketing"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cardCls}>
          <h3 className="font-extrabold">Vendas dos últimos 7 dias</h3>
          <div className="mt-5 flex h-40 items-end gap-2" role="img" aria-label="Gráfico de vendas dos últimos 7 dias">
            {days.map((d, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-2">
                <span className="text-[11px] font-bold text-sand">
                  {d.total > 0 ? Math.round(d.total) : ""}
                </span>
                <div
                  className="w-full rounded-t-lg bg-gradient-to-t from-brasa to-brasa2"
                  style={{ height: `${Math.max(4, (d.total / maxDay) * 110)}px` }}
                  title={`${d.label}: ${money(d.total)}`}
                />
                <span className="text-xs capitalize text-sand">{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={cardCls}>
          <h3 className="font-extrabold">Mais vendidos (demonstração)</h3>
          {top.length === 0 ? (
            <p className="mt-3 text-sm text-sand">Ainda não há pedidos.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {top.map(([name, qty]) => (
                <li key={name} className="flex items-center justify-between gap-3 text-sm">
                  <span>{name}</span>
                  <span className="rounded-full bg-panel2 px-2.5 py-0.5 font-extrabold">{qty} un.</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cardCls}>
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold">⚠️ Alertas de estoque</h3>
            <button onClick={() => go("estoque")} className="text-sm font-bold text-brasa2 hover:underline">
              Abrir estoque
            </button>
          </div>
          {alerts.length === 0 ? (
            <p className="mt-3 text-sm text-sand">Nenhum item abaixo do estoque mínimo. 🎉</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {alerts.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <span>{p.name}</span>
                  <strong className={p.stock === 0 ? "text-red-400" : "text-amber-400"}>
                    {p.stock === 0 ? "Esgotado" : `${p.stock} un. (mín. ${p.minStock})`}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={cardCls}>
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold">Pedidos recentes</h3>
            <button onClick={() => go("pedidos")} className="text-sm font-bold text-brasa2 hover:underline">
              Ver todos
            </button>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {state.orders.slice(0, 5).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3">
                <span>
                  <strong>{o.code}</strong> · {o.customerName}
                </span>
                <span className="flex items-center gap-2">
                  <StatusPill status={o.status} />
                  <strong>{money(o.total)}</strong>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function StatusPill({ status }: { status: OrderStatus }) {
  const styles: Record<OrderStatus, string> = {
    novo: "bg-red-600 text-white",
    confirmado: "bg-sky-600 text-white",
    preparando: "bg-amber-500 text-[#1c1005]",
    saiu: "bg-violet-600 text-white",
    entregue: "bg-emerald-600 text-white",
    cancelado: "bg-cream/15 text-sand",
  };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${styles[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

function printComanda(order: Order, storeName: string) {
  const win = window.open("", "_blank", "width=380,height=640");
  if (!win) return;
  const rows = order.items
    .map(
      (i) =>
        `<div><strong>${i.qty}× ${i.name}</strong>${i.point ? ` · ${i.point}` : ""}` +
        i.extras.map((e) => `<div style="padding-left:14px">+ ${e.name}</div>`).join("") +
        (i.obs ? `<div style="padding-left:14px">OBS: ${i.obs}</div>` : "") +
        `</div>`,
    )
    .join("");
  win.document.write(`<!doctype html><html><head><title>Comanda ${order.code}</title>
    <style>body{font-family:monospace;width:280px;margin:0 auto;padding:12px;color:#000}
    h1{font-size:18px;text-align:center;margin:0} .c{text-align:center} hr{border:none;border-top:1px dashed #000}
    .row{display:flex;justify-content:space-between} @media print{button{display:none}}</style></head>
    <body><h1>${storeName}</h1><p class="c">COMANDA ${order.code}</p><hr>
    <p>${new Date(order.createdAt).toLocaleString("pt-BR")}<br>
    Cliente: ${order.customerName} · ${order.phone}<br>
    ${order.mode === "mesa" ? `MESA ${order.tableNumber ?? ""}` : order.mode === "entrega" ? `Entrega: ${order.address ?? ""} (${order.zoneName ?? ""})` : "Retirada no balcão"}
    ${order.scheduledFor ? `<br><strong>AGENDADO: ${new Date(order.scheduledFor).toLocaleString("pt-BR")}</strong>` : ""}
    ${order.driverName ? `<br>Entregador: ${order.driverName}` : ""}</p><hr>${rows}<hr>
    ${order.obs ? `<p>OBS: ${order.obs}</p><hr>` : ""}
    <div class="row"><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
    ${order.discount > 0 ? `<div class="row"><span>Desconto</span><span>-${money(order.discount)}</span></div>` : ""}
    ${(order.cashbackUsed ?? 0) > 0 ? `<div class="row"><span>Cashback</span><span>-${money(order.cashbackUsed!)}</span></div>` : ""}
    <div class="row"><span>Taxa</span><span>${money(order.fee)}</span></div>
    <div class="row"><strong>TOTAL</strong><strong>${money(order.total)}</strong></div>
    <p>Pagamento: ${order.payment === "pix" ? "Pix" : order.payment === "cartao" ? "Cartão" : "Dinheiro"}${order.changeFor ? ` · troco para ${money(order.changeFor)}` : ""}</p>
    <p class="c">Demonstração — empresa fictícia</p>
    <button onclick="window.print()">Imprimir</button>
    <script>window.onload=()=>window.print()</script></body></html>`);
  win.document.close();
}

function Orders({ toast }: { toast: (m: string) => void }) {
  const { state, setOrderStatus, update } = useStore();
  const [filter, setFilter] = useState<OrderStatus | "todos">("todos");
  const [channelFilter, setChannelFilter] = useState<OrderChannel | "todos">("todos");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<Order | null>(null);

  const orders = state.orders.filter((o) => {
    const byStatus = filter === "todos" || o.status === filter;
    const byChannel = channelFilter === "todos" || (o.channel ?? "cardapio") === channelFilter;
    const q = search.trim().toLowerCase();
    const bySearch =
      !q ||
      o.code.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.phone.includes(q.replace(/\D/g, ""));
    return byStatus && byChannel && bySearch;
  });
  const liveDetail = detail ? state.orders.find((o) => o.id === detail.id) ?? detail : null;

  function advance(order: Order) {
    const idx = STATUS_FLOW.indexOf(order.status);
    if (idx < 0 || idx >= STATUS_FLOW.length - 1) return;
    const next = STATUS_FLOW[idx + 1];
    setOrderStatus(order.id, next);
    toast(`Pedido ${order.code}: ${STATUS_LABEL[next]}`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por código, cliente ou telefone…" className={inputCls} aria-label="Buscar pedidos" />
        <select value={filter} onChange={(e) => setFilter(e.target.value as OrderStatus | "todos")} className={`${inputCls} sm:max-w-56`} aria-label="Filtrar por status">
          <option value="todos">Todos os status</option>
          {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </select>
        <select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value as OrderChannel | "todos")} className={`${inputCls} sm:max-w-56`} aria-label="Filtrar por canal">
          <option value="todos">Todos os canais</option>
          {(Object.keys(CHANNEL_LABEL) as OrderChannel[]).map((c) => (
            <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>
          ))}
        </select>
      </div>
      <p className="text-sm text-sand">
        Canal mostra de onde o pedido veio. Na demonstração, pedidos de iFood/WhatsApp são
        exemplos lançados no painel — a integração automática com o iFood é um passo de produção.
      </p>

      {orders.length === 0 ? (
        <EmptyState title="Nenhum pedido neste filtro" hint="Pedidos feitos na loja aparecem aqui na hora." />
      ) : (
        <div className="grid gap-3">
          {orders.map((o) => (
            <article key={o.id} className={`rounded-2xl border bg-panel p-4 ${o.status === "novo" ? "border-red-500/60" : "border-cream/10"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>{o.code}</strong> · {o.customerName}
                  {o.demo && <span className="ml-2 rounded-full bg-cream/10 px-2 py-0.5 text-[11px] font-bold text-sand">demo</span>}
                  <p className="text-sm text-sand">
                    {new Date(o.createdAt).toLocaleString("pt-BR")} ·{" "}
                    {o.mode === "entrega" ? o.zoneName : o.mode === "mesa" ? `Mesa ${o.tableNumber ?? ""}` : "Retirada"} ·{" "}
                    {o.items.reduce((s, i) => s + i.qty, 0)} itens
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-extrabold">
                    <span className="rounded-full bg-brasa/15 px-2.5 py-0.5 text-brasa2">
                      {CHANNEL_LABEL[o.channel ?? "cardapio"]}
                    </span>
                    <span className="rounded-full bg-cream/10 px-2.5 py-0.5 text-sand">
                      Origem: {o.origin?.label ?? "Direto"}
                      {o.origin?.campaign ? ` · ${o.origin.campaign}` : ""}
                    </span>
                    {o.scheduledFor && (
                      <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-amber-300">
                        📅 Agendado {new Date(o.scheduledFor).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                      </span>
                    )}
                    {o.driverName && (
                      <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-violet-300">
                        🛵 {o.driverName}
                      </span>
                    )}
                    {o.rating && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">
                        ⭐ {o.rating.stars}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <StatusPill status={o.status} />
                  <strong className="text-lg">{money(o.total)}</strong>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => setDetail(o)} className={`${btnGhost} px-4 py-2 text-sm`}>Detalhes</button>
                {o.status !== "entregue" && o.status !== "cancelado" && (
                  <button onClick={() => advance(o)} className={`${btnPrimary} px-4 py-2 text-sm`}>
                    Avançar: {STATUS_LABEL[STATUS_FLOW[STATUS_FLOW.indexOf(o.status) + 1]]}
                  </button>
                )}
                {o.status !== "cancelado" && o.status !== "entregue" && (
                  <button
                    onClick={() => {
                      setOrderStatus(o.id, "cancelado");
                      toast(`Pedido ${o.code} cancelado — estoque devolvido`);
                    }}
                    className="rounded-full border border-red-500/50 px-4 py-2 text-sm font-bold text-red-400 hover:bg-red-500/10"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  onClick={() => printComanda(o, state.settings.storeName)}
                  className={`${btnGhost} px-4 py-2 text-sm`}
                >
                  🖨️ Comanda
                </button>
                {o.mode === "entrega" && o.status !== "cancelado" && o.status !== "entregue" && (
                  <select
                    value={o.driverId ?? ""}
                    aria-label={`Entregador do pedido ${o.code}`}
                    onChange={(e) => {
                      const driver = state.drivers.find((d) => d.id === e.target.value);
                      update((draft) => {
                        const order = draft.orders.find((x) => x.id === o.id);
                        if (order) {
                          order.driverId = driver?.id;
                          order.driverName = driver?.name;
                        }
                        return draft;
                      });
                      toast(driver ? `${driver.name} atribuído ao pedido ${o.code}` : "Entregador removido");
                    }}
                    className="rounded-full border border-cream/20 bg-coal px-4 py-2 text-sm font-bold"
                  >
                    <option value="">🛵 Atribuir entregador</option>
                    {state.drivers.filter((d) => d.active).map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                )}
                <a
                  className={`${btnGhost} px-4 py-2 text-sm`}
                  target="_blank"
                  rel="noreferrer"
                  href={`https://wa.me/55${o.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Olá, ${o.customerName}! Aqui é da Brasa Burger sobre o pedido ${o.code}.`)}`}
                >
                  WhatsApp do cliente
                </a>
              </div>
            </article>
          ))}
        </div>
      )}

      {liveDetail && (
        <Modal title={`Pedido ${liveDetail.code}`} onClose={() => setDetail(null)} wide>
          <div className="space-y-3 text-sm text-sand">
            <p><strong className="text-cream">{liveDetail.customerName}</strong> · {liveDetail.phone}</p>
            <p>{new Date(liveDetail.createdAt).toLocaleString("pt-BR")} · <StatusPill status={liveDetail.status} /></p>
            <p>
              {liveDetail.mode === "entrega"
                ? `Entrega — ${liveDetail.zoneName ?? ""}: ${liveDetail.address ?? ""}`
                : liveDetail.mode === "mesa"
                  ? `Mesa ${liveDetail.tableNumber ?? ""} (QR)`
                  : "Retirada no balcão"}
            </p>
            <p>
              Canal: {CHANNEL_LABEL[liveDetail.channel ?? "cardapio"]} · Origem:{" "}
              {liveDetail.origin?.label ?? "Direto"}
              {liveDetail.origin?.source ? ` (utm_source=${liveDetail.origin.source}` : ""}
              {liveDetail.origin?.medium ? `, utm_medium=${liveDetail.origin.medium}` : ""}
              {liveDetail.origin?.campaign ? `, utm_campaign=${liveDetail.origin.campaign}` : ""}
              {liveDetail.origin?.source ? ")" : ""}
              {liveDetail.scheduledFor
                ? ` · Agendado para ${new Date(liveDetail.scheduledFor).toLocaleString("pt-BR")}`
                : ""}
              {liveDetail.driverName ? ` · Entregador: ${liveDetail.driverName}` : ""}
            </p>
            <p>
              Pagamento: {liveDetail.payment === "pix" ? "Pix" : liveDetail.payment === "cartao" ? "Cartão" : "Dinheiro"}
              {liveDetail.changeFor ? ` (troco para ${money(liveDetail.changeFor)})` : ""}
              {liveDetail.couponCode ? ` · Cupom ${liveDetail.couponCode}` : ""}
            </p>
            <ul className="space-y-1.5 rounded-xl bg-coal p-4">
              {liveDetail.items.map((i, idx) => (
                <li key={idx} className="flex justify-between gap-3">
                  <span>
                    {i.qty}× {i.name}
                    {i.point && ` · ${i.point}`}
                    {i.extras.length > 0 && ` (+ ${i.extras.map((e) => e.name).join(", ")})`}
                    {i.obs && ` — “${i.obs}”`}
                  </span>
                  <strong className="text-cream">
                    {money((i.unitPrice + i.extras.reduce((s, e) => s + e.price, 0)) * i.qty)}
                  </strong>
                </li>
              ))}
            </ul>
            {liveDetail.obs && <p>Obs.: {liveDetail.obs}</p>}
            <div className="space-y-1 border-t border-cream/10 pt-3">
              <p className="flex justify-between"><span>Subtotal</span><span>{money(liveDetail.subtotal)}</span></p>
              {liveDetail.discount > 0 && <p className="flex justify-between text-emerald-400"><span>Desconto</span><span>−{money(liveDetail.discount)}</span></p>}
              {(liveDetail.cashbackUsed ?? 0) > 0 && <p className="flex justify-between text-emerald-400"><span>Cashback usado</span><span>−{money(liveDetail.cashbackUsed!)}</span></p>}
              {(liveDetail.cashbackEarned ?? 0) > 0 && <p className="flex justify-between"><span>Cashback que o cliente ganha</span><span>{money(liveDetail.cashbackEarned!)}{liveDetail.cashbackCredited ? " (creditado)" : " (na entrega)"}</span></p>}
              <p className="flex justify-between"><span>CMV do pedido</span><span>{money(orderCost(liveDetail))}</span></p>
              {liveDetail.rating && <p>Avaliação do cliente: ⭐ {liveDetail.rating.stars}{liveDetail.rating.comment ? ` — “${liveDetail.rating.comment}”` : ""}</p>}
              <p className="flex justify-between"><span>Taxa</span><span>{money(liveDetail.fee)}</span></p>
              <p className="flex justify-between text-base font-black text-cream"><span>Total</span><span>{money(liveDetail.total)}</span></p>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Products({ toast }: { toast: (m: string) => void }) {
  const { state, update } = useStore();
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [search, setSearch] = useState("");
  const products = state.products.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar produto…" className={inputCls} aria-label="Buscar produto" />
        <button onClick={() => setEditing("new")} className={`${btnPrimary} shrink-0`}>+ Novo produto</button>
      </div>

      {products.length === 0 ? (
        <EmptyState title="Nenhum produto encontrado" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((p) => (
            <article key={p.id} className="overflow-hidden rounded-2xl border border-cream/10 bg-panel">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.image} alt={p.name} loading="lazy" className="h-32 w-full object-cover" />
              <div className="space-y-1.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-extrabold leading-snug">{p.name}</h3>
                  <strong>{money(productPrice(p))}</strong>
                </div>
                <p className="text-sm text-sand">
                  {state.categories.find((c) => c.id === p.categoryId)?.name ?? "Sem categoria"} ·{" "}
                  <span className={p.stock === 0 ? "font-bold text-red-400" : p.stock <= p.minStock ? "font-bold text-amber-400" : ""}>
                    estoque {p.stock} un.
                  </span>
                  {!p.active && " · inativo"}
                  {p.featured && " · destaque"}
                  {p.offerOfDay && " · oferta do dia"}
                </p>
                <p className="text-sm text-sand">
                  Custo {money(p.cost ?? 0)} · margem{" "}
                  <strong className={(productMargin(p) ?? 0) < 40 ? "text-red-400" : "text-emerald-400"}>
                    {productMargin(p) != null ? `${productMargin(p)!.toFixed(0)}%` : "—"}
                  </strong>
                  {(productMargin(p) ?? 100) < 40 && " ⚠️ margem baixa"}
                  {(p.badges?.length ?? 0) > 0 && ` · ${p.badges!.map((b) => BADGE_LABEL[b]).join(" · ")}`}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button onClick={() => setEditing(p)} className={`${btnGhost} px-3.5 py-1.5 text-sm`}>Editar</button>
                  <button
                    onClick={() => {
                      update((d) => {
                        const prod = d.products.find((x) => x.id === p.id);
                        if (prod) prod.active = !prod.active;
                        return d;
                      });
                      toast(p.active ? `${p.name} desativado` : `${p.name} ativado`);
                    }}
                    className={`${btnGhost} px-3.5 py-1.5 text-sm`}
                  >
                    {p.active ? "Desativar" : "Ativar"}
                  </button>
                  <button
                    onClick={() => {
                      if (!confirm(`Excluir ${p.name}?`)) return;
                      update((d) => {
                        d.products = d.products.filter((x) => x.id !== p.id);
                        return d;
                      });
                      toast("Produto excluído");
                    }}
                    className="rounded-full border border-red-500/50 px-3.5 py-1.5 text-sm font-bold text-red-400 hover:bg-red-500/10"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <ExtrasManager toast={toast} />

      {editing && (
        <ProductForm
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          toast={toast}
        />
      )}
    </div>
  );
}

function ProductForm({
  initial,
  onClose,
  toast,
}: {
  initial: Product | null;
  onClose: () => void;
  toast: (m: string) => void;
}) {
  const { state, update } = useStore();
  const [form, setForm] = useState<Product>(
    initial ?? {
      id: uid(),
      name: "",
      description: "",
      price: 0,
      promoPrice: null,
      categoryId: state.categories[0]?.id ?? "",
      image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=900&auto=format&fit=crop",
      stock: 10,
      minStock: 5,
      active: true,
      featured: false,
      extraIds: [],
      meatPoint: false,
      cost: 0,
      badges: [],
      offerOfDay: false,
    },
  );
  const set = <K extends keyof Product>(key: K, value: Product[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const num = (v: string) => Number(v.replace(",", ".")) || 0;

  function save() {
    if (!form.name.trim()) return toast("Informe o nome do produto");
    if (form.price <= 0) return toast("Informe um preço válido");
    update((d) => {
      const idx = d.products.findIndex((p) => p.id === form.id);
      if (idx >= 0) d.products[idx] = form;
      else d.products.unshift(form);
      return d;
    });
    toast(initial ? "Produto atualizado — já vale na loja" : "Produto criado — já aparece na loja");
    onClose();
  }

  return (
    <Modal title={initial ? `Editar ${initial.name}` : "Novo produto"} onClose={onClose} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome"><input value={form.name} onChange={(e) => set("name", e.target.value)} className={inputCls} /></Field>
        <Field label="Categoria">
          <select value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)} className={inputCls}>
            {state.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Descrição">
            <textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={2} className={inputCls} />
          </Field>
        </div>
        <Field label="Preço (R$)"><input inputMode="decimal" value={form.price || ""} onChange={(e) => set("price", num(e.target.value))} className={inputCls} /></Field>
        <Field label="Preço promocional (opcional)">
          <input inputMode="decimal" value={form.promoPrice ?? ""} onChange={(e) => set("promoPrice", e.target.value ? num(e.target.value) : null)} className={inputCls} />
        </Field>
        <Field label="Custo unitário / ficha técnica (R$)">
          <input inputMode="decimal" value={form.cost || ""} onChange={(e) => set("cost", num(e.target.value))} className={inputCls} />
        </Field>
        <div className="self-end pb-1 text-sm text-sand">
          Margem:{" "}
          <strong className={(productMargin(form) ?? 0) < 40 ? "text-red-400" : "text-emerald-400"}>
            {productMargin(form) != null ? `${productMargin(form)!.toFixed(0)}%` : "informe custo e preço"}
          </strong>
          {(productMargin(form) ?? 100) < 40 && " — abaixo de 40%, revise preço ou custo"}
        </div>
        <Field label="Estoque atual (un.)"><input type="number" min={0} value={form.stock} onChange={(e) => set("stock", Math.max(0, num(e.target.value)))} className={inputCls} /></Field>
        <Field label="Estoque mínimo (alerta)"><input type="number" min={0} value={form.minStock} onChange={(e) => set("minStock", Math.max(0, num(e.target.value)))} className={inputCls} /></Field>
        <div className="sm:col-span-2">
          <Field label="URL da foto">
            <input value={form.image} onChange={(e) => set("image", e.target.value)} className={inputCls} />
          </Field>
          {form.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={form.image} alt={`Foto de ${form.name || "produto"}`} className="mt-3 h-36 w-full rounded-2xl object-cover" />
          )}
        </div>
        <div className="sm:col-span-2">
          <span className="mb-2 block text-sm font-semibold text-sand">Adicionais disponíveis</span>
          <div className="flex flex-wrap gap-2">
            {state.extras.filter((e) => e.active).map((e) => {
              const on = form.extraIds.includes(e.id);
              return (
                <button
                  key={e.id}
                  onClick={() => set("extraIds", on ? form.extraIds.filter((x) => x !== e.id) : [...form.extraIds, e.id])}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-bold ${on ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}
                >
                  {e.name} · {money(e.price)}
                </button>
              );
            })}
          </div>
        </div>
        <div className="sm:col-span-2">
          <span className="mb-2 block text-sm font-semibold text-sand">Selos no cardápio</span>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(BADGE_LABEL) as (keyof typeof BADGE_LABEL)[]).map((badge) => {
              const on = (form.badges ?? []).includes(badge);
              return (
                <button
                  key={badge}
                  onClick={() =>
                    set("badges", on ? (form.badges ?? []).filter((b) => b !== badge) : [...(form.badges ?? []), badge])
                  }
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-bold ${on ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}
                >
                  {BADGE_LABEL[badge]}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap gap-5 sm:col-span-2">
          {(
            [
              ["active", "Ativo na loja"],
              ["featured", "Destaque"],
              ["meatPoint", "Perguntar ponto da carne"],
              ["offerOfDay", "Oferta do dia (com contagem)"],
            ] as [keyof Product, string][]
          ).map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={Boolean(form[key])}
                onChange={(e) => set(key, e.target.checked as never)}
                className="h-5 w-5 accent-[#ff7a1a]"
              />
              {label}
            </label>
          ))}
        </div>
      </div>
      <div className="mt-6 flex gap-3">
        <button onClick={save} className={btnPrimary}>Salvar produto</button>
        <button onClick={onClose} className={btnGhost}>Cancelar</button>
      </div>
    </Modal>
  );
}

function ExtrasManager({ toast }: { toast: (m: string) => void }) {
  const { state, update } = useStore();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  return (
    <div className={cardCls}>
      <h3 className="font-extrabold">Adicionais</h3>
      <div className="mt-3 flex flex-wrap gap-2">
        {state.extras.map((e) => (
          <span key={e.id} className="flex items-center gap-2 rounded-full border border-cream/15 px-3.5 py-1.5 text-sm">
            {e.name} · {money(e.price)}
            <button
              aria-label={`Excluir adicional ${e.name}`}
              className="font-black text-red-400"
              onClick={() => {
                update((d) => {
                  d.extras = d.extras.filter((x) => x.id !== e.id);
                  d.products.forEach((p) => (p.extraIds = p.extraIds.filter((x) => x !== e.id)));
                  return d;
                });
                toast("Adicional excluído");
              }}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Novo adicional (ex.: Molho picante)" className={inputCls} />
        <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Preço (R$)" inputMode="decimal" className={`${inputCls} sm:max-w-36`} />
        <button
          className={`${btnGhost} shrink-0`}
          onClick={() => {
            const value = Number(price.replace(",", "."));
            if (!name.trim() || !(value > 0)) return toast("Informe nome e preço do adicional");
            update((d) => {
              d.extras.push({ id: uid(), name: name.trim(), price: value, active: true });
              return d;
            });
            setName("");
            setPrice("");
            toast("Adicional criado — vincule nos produtos");
          }}
        >
          Adicionar
        </button>
      </div>
    </div>
  );
}

function Categories({ toast }: { toast: (m: string) => void }) {
  const { state, update } = useStore();
  const [name, setName] = useState("");
  const categories = [...state.categories].sort((a, b) => a.order - b.order);

  const move = (id: string, dir: -1 | 1) =>
    update((d) => {
      const sorted = [...d.categories].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((c) => c.id === id);
      const swap = idx + dir;
      if (swap < 0 || swap >= sorted.length) return d;
      [sorted[idx].order, sorted[swap].order] = [sorted[swap].order, sorted[idx].order];
      d.categories = sorted;
      return d;
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nova categoria (ex.: Sobremesas)" className={inputCls} />
        <button
          className={`${btnPrimary} shrink-0`}
          onClick={() => {
            if (!name.trim()) return toast("Informe o nome da categoria");
            update((d) => {
              d.categories.push({
                id: uid(),
                name: name.trim(),
                order: Math.max(0, ...d.categories.map((c) => c.order)) + 1,
                active: true,
              });
              return d;
            });
            setName("");
            toast("Categoria criada");
          }}
        >
          + Criar categoria
        </button>
      </div>
      <div className="grid gap-3">
        {categories.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-cream/10 bg-panel p-4">
            <input
              value={c.name}
              aria-label={`Nome da categoria ${c.name}`}
              onChange={(e) =>
                update((d) => {
                  const cat = d.categories.find((x) => x.id === c.id);
                  if (cat) cat.name = e.target.value;
                  return d;
                })
              }
              className={`${inputCls} max-w-xs font-bold`}
            />
            <span className="text-sm text-sand">
              {state.products.filter((p) => p.categoryId === c.id).length} produtos
            </span>
            <div className="ml-auto flex gap-2">
              <button onClick={() => move(c.id, -1)} aria-label="Mover para cima" className={`${btnGhost} px-3 py-1.5`}>↑</button>
              <button onClick={() => move(c.id, 1)} aria-label="Mover para baixo" className={`${btnGhost} px-3 py-1.5`}>↓</button>
              <button
                onClick={() =>
                  update((d) => {
                    const cat = d.categories.find((x) => x.id === c.id);
                    if (cat) cat.active = !cat.active;
                    return d;
                  })
                }
                className={`${btnGhost} px-3.5 py-1.5 text-sm`}
              >
                {c.active ? "Desativar" : "Ativar"}
              </button>
              <button
                onClick={() => {
                  if (state.products.some((p) => p.categoryId === c.id))
                    return toast("Mova os produtos antes de excluir a categoria");
                  update((d) => {
                    d.categories = d.categories.filter((x) => x.id !== c.id);
                    return d;
                  });
                  toast("Categoria excluída");
                }}
                className="rounded-full border border-red-500/50 px-3.5 py-1.5 text-sm font-bold text-red-400 hover:bg-red-500/10"
              >
                Excluir
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Stock({ toast }: { toast: (m: string) => void }) {
  const { state, adjustStock } = useStore();
  const [target, setTarget] = useState<Product | null>(null);
  const [type, setType] = useState<"entrada" | "saida" | "ajuste">("entrada");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {state.products.map((p) => {
          const status = p.stock === 0 ? "Esgotado" : p.stock <= p.minStock ? "Estoque baixo" : "OK";
          const color = p.stock === 0 ? "text-red-400" : p.stock <= p.minStock ? "text-amber-400" : "text-emerald-400";
          return (
            <article key={p.id} className="rounded-2xl border border-cream/10 bg-panel p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold leading-snug">{p.name}</h3>
                  <p className="text-sm text-sand">Mínimo: {p.minStock} un.</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-black">{p.stock}</p>
                  <p className={`text-xs font-extrabold ${color}`}>{status}</p>
                </div>
              </div>
              <button onClick={() => { setTarget(p); setQty(""); setReason(""); setType("entrada"); }} className={`${btnGhost} mt-3 px-4 py-2 text-sm`}>
                Movimentar estoque
              </button>
            </article>
          );
        })}
      </div>

      <div className={cardCls}>
        <h3 className="font-extrabold">Histórico de movimentações</h3>
        {state.movements.length === 0 ? (
          <p className="mt-2 text-sm text-sand">Nenhuma movimentação registrada.</p>
        ) : (
          <ul className="mt-3 divide-y divide-cream/10 text-sm">
            {state.movements.slice(0, 30).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <strong>{m.productName}</strong> · {m.reason}
                  <span className="block text-xs text-sand">
                    {new Date(m.createdAt).toLocaleString("pt-BR")} · {m.type}
                  </span>
                </span>
                <strong className={m.qty >= 0 ? "text-emerald-400" : "text-red-400"}>
                  {m.qty >= 0 ? "+" : ""}{m.qty} un.
                </strong>
              </li>
            ))}
          </ul>
        )}
      </div>

      {target && (
        <Modal title={`Estoque — ${target.name}`} onClose={() => setTarget(null)}>
          <p className="mb-4 text-sand">
            Saldo atual: <strong className="text-cream">{target.stock} un.</strong> (mínimo {target.minStock})
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["entrada", "Entrada"],
                ["saida", "Saída"],
                ["ajuste", "Ajuste"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setType(value)}
                className={`rounded-xl border px-3 py-2.5 font-extrabold ${type === value ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-4">
            <Field label={type === "ajuste" ? "Novo saldo (un.)" : "Quantidade (un.)"}>
              <input type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Motivo">
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: produção do dia, compra, perda…" className={inputCls} />
            </Field>
          </div>
          <div className="mt-5 flex gap-3">
            <button
              className={btnPrimary}
              onClick={() => {
                const value = Number(qty);
                if (qty === "" || Number.isNaN(value) || value < 0)
                  return toast("Informe uma quantidade válida");
                if (type !== "ajuste" && value === 0) return toast("Quantidade precisa ser maior que zero");
                adjustStock(target.id, type, value, reason.trim());
                toast("Estoque atualizado");
                setTarget(null);
              }}
            >
              Registrar
            </button>
            <button className={btnGhost} onClick={() => setTarget(null)}>Cancelar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Coupons({ toast }: { toast: (m: string) => void }) {
  const { state, update } = useStore();
  const [editing, setEditing] = useState<Coupon | "new" | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => setEditing("new")} className={btnPrimary}>+ Novo cupom</button>
      </div>
      {state.coupons.length === 0 ? (
        <EmptyState title="Nenhum cupom cadastrado" hint="Crie um cupom para divulgar nas redes da loja." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {state.coupons.map((c) => (
            <article key={c.id} className="rounded-2xl border border-cream/10 bg-panel p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-black tracking-wide">{c.code}</h3>
                  <p className="text-sm text-sand">
                    {c.type === "percent" ? `${c.value}% de desconto` : `${money(c.value)} de desconto`} ·
                    pedido mínimo {money(c.minOrder)}
                  </p>
                  <p className="text-sm text-sand">
                    Válido até {new Date(c.expiresAt + "T12:00:00").toLocaleDateString("pt-BR")} ·{" "}
                    {c.usedCount} usos{c.usageLimit != null ? ` de ${c.usageLimit}` : ""} ·{" "}
                    {c.active ? "ativo" : "inativo"}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${c.active ? "bg-emerald-600 text-white" : "bg-cream/15 text-sand"}`}>
                  {c.active ? "Ativo" : "Inativo"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => setEditing(c)} className={`${btnGhost} px-3.5 py-1.5 text-sm`}>Editar</button>
                <button
                  onClick={() => update((d) => { const x = d.coupons.find((y) => y.id === c.id); if (x) x.active = !x.active; return d; })}
                  className={`${btnGhost} px-3.5 py-1.5 text-sm`}
                >
                  {c.active ? "Desativar" : "Ativar"}
                </button>
                <button
                  onClick={() => { update((d) => { d.coupons = d.coupons.filter((x) => x.id !== c.id); return d; }); toast("Cupom excluído"); }}
                  className="rounded-full border border-red-500/50 px-3.5 py-1.5 text-sm font-bold text-red-400 hover:bg-red-500/10"
                >
                  Excluir
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {editing && (
        <CouponForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} toast={toast} />
      )}
    </div>
  );
}

function CouponForm({ initial, onClose, toast }: { initial: Coupon | null; onClose: () => void; toast: (m: string) => void }) {
  const { update } = useStore();
  const [form, setForm] = useState<Coupon>(
    initial ?? {
      id: uid(), code: "", type: "percent", value: 10, minOrder: 0,
      expiresAt: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      active: true, usageLimit: null, usedCount: 0,
    },
  );
  const set = <K extends keyof Coupon>(k: K, v: Coupon[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Modal title={initial ? `Editar cupom ${initial.code}` : "Novo cupom"} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Código"><input value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s/g, ""))} placeholder="Ex.: BRASA10" className={inputCls} /></Field>
        <Field label="Tipo">
          <select value={form.type} onChange={(e) => set("type", e.target.value as Coupon["type"])} className={inputCls}>
            <option value="percent">Percentual (%)</option>
            <option value="fixed">Valor fixo (R$)</option>
          </select>
        </Field>
        <Field label={form.type === "percent" ? "Desconto (%)" : "Desconto (R$)"}>
          <input type="number" min={0} value={form.value || ""} onChange={(e) => set("value", Number(e.target.value) || 0)} className={inputCls} />
        </Field>
        <Field label="Pedido mínimo (R$)">
          <input type="number" min={0} value={form.minOrder || ""} onChange={(e) => set("minOrder", Number(e.target.value) || 0)} className={inputCls} />
        </Field>
        <Field label="Validade"><input type="date" value={form.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} className={inputCls} /></Field>
        <Field label="Limite de usos (vazio = sem limite)">
          <input type="number" min={1} value={form.usageLimit ?? ""} onChange={(e) => set("usageLimit", e.target.value ? Number(e.target.value) : null)} className={inputCls} />
        </Field>
        <label className="flex cursor-pointer items-center gap-2 font-semibold">
          <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} className="h-5 w-5 accent-[#ff7a1a]" />
          Cupom ativo
        </label>
      </div>
      <div className="mt-6 flex gap-3">
        <button
          className={btnPrimary}
          onClick={() => {
            if (!form.code) return toast("Informe o código do cupom");
            if (form.value <= 0) return toast("Informe o valor do desconto");
            update((d) => {
              const idx = d.coupons.findIndex((c) => c.id === form.id);
              if (idx >= 0) d.coupons[idx] = form;
              else d.coupons.unshift(form);
              return d;
            });
            toast("Cupom salvo — já vale no carrinho");
            onClose();
          }}
        >
          Salvar cupom
        </button>
        <button className={btnGhost} onClick={onClose}>Cancelar</button>
      </div>
    </Modal>
  );
}

function Zones({ toast }: { toast: (m: string) => void }) {
  const { state, update } = useStore();
  const [editing, setEditing] = useState<Zone | "new" | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-sand">Taxa, pedido mínimo e prazo por bairro/região.</p>
        <button onClick={() => setEditing("new")} className={`${btnPrimary} shrink-0`}>+ Nova zona</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {state.zones.map((z) => (
          <article key={z.id} className="rounded-2xl border border-cream/10 bg-panel p-4">
            <h3 className="font-extrabold leading-snug">{z.name}</h3>
            <p className="mt-1 text-sm text-sand">
              Taxa {money(z.fee)} · mínimo {money(z.minOrder)} · {z.eta} · {z.active ? "ativa" : "inativa"}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => setEditing(z)} className={`${btnGhost} px-3.5 py-1.5 text-sm`}>Editar</button>
              <button
                onClick={() => update((d) => { const x = d.zones.find((y) => y.id === z.id); if (x) x.active = !x.active; return d; })}
                className={`${btnGhost} px-3.5 py-1.5 text-sm`}
              >
                {z.active ? "Desativar" : "Ativar"}
              </button>
              <button
                onClick={() => { update((d) => { d.zones = d.zones.filter((x) => x.id !== z.id); return d; }); toast("Zona excluída"); }}
                className="rounded-full border border-red-500/50 px-3.5 py-1.5 text-sm font-bold text-red-400 hover:bg-red-500/10"
              >
                Excluir
              </button>
            </div>
          </article>
        ))}
      </div>
      {editing && (
        <ZoneForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} toast={toast} />
      )}
    </div>
  );
}

function ZoneForm({ initial, onClose, toast }: { initial: Zone | null; onClose: () => void; toast: (m: string) => void }) {
  const { update } = useStore();
  const [form, setForm] = useState<Zone>(
    initial ?? { id: uid(), name: "", fee: 5, minOrder: 20, eta: "40–55 min", active: true },
  );
  const set = <K extends keyof Zone>(k: K, v: Zone[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Modal title={initial ? "Editar zona de entrega" : "Nova zona de entrega"} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Nome da zona/bairros"><input value={form.name} onChange={(e) => set("name", e.target.value)} className={inputCls} /></Field>
        </div>
        <Field label="Taxa de entrega (R$)"><input type="number" min={0} step="0.5" value={form.fee} onChange={(e) => set("fee", Number(e.target.value) || 0)} className={inputCls} /></Field>
        <Field label="Pedido mínimo (R$)"><input type="number" min={0} value={form.minOrder} onChange={(e) => set("minOrder", Number(e.target.value) || 0)} className={inputCls} /></Field>
        <Field label="Prazo estimado"><input value={form.eta} onChange={(e) => set("eta", e.target.value)} placeholder="Ex.: 40–55 min" className={inputCls} /></Field>
        <label className="flex cursor-pointer items-center gap-2 self-end pb-2 font-semibold">
          <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} className="h-5 w-5 accent-[#ff7a1a]" />
          Zona ativa
        </label>
      </div>
      <div className="mt-6 flex gap-3">
        <button
          className={btnPrimary}
          onClick={() => {
            if (!form.name.trim()) return toast("Informe o nome da zona");
            update((d) => {
              const idx = d.zones.findIndex((z) => z.id === form.id);
              if (idx >= 0) d.zones[idx] = form;
              else d.zones.push(form);
              return d;
            });
            toast("Zona salva");
            onClose();
          }}
        >
          Salvar zona
        </button>
        <button className={btnGhost} onClick={onClose}>Cancelar</button>
      </div>
    </Modal>
  );
}

function Customers() {
  const { state } = useStore();
  const [search, setSearch] = useState("");
  const customers = useMemo(() => {
    const map = new Map<string, { name: string; phone: string; orders: number; spent: number; last: string }>();
    for (const o of state.orders) {
      const key = o.phone.replace(/\D/g, "");
      const current = map.get(key) ?? { name: o.customerName, phone: o.phone, orders: 0, spent: 0, last: o.createdAt };
      current.orders += 1;
      if (o.status !== "cancelado") current.spent += o.total;
      if (o.createdAt > current.last) current.last = o.createdAt;
      map.set(key, current);
    }
    return [...map.values()].sort((a, b) => b.spent - a.spent);
  }, [state.orders]);
  const visible = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      c.phone.includes(search.replace(/\D/g, "")),
  );

  return (
    <div className="space-y-4">
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente por nome ou telefone…" className={inputCls} aria-label="Buscar cliente" />
      {visible.length === 0 ? (
        <EmptyState title="Nenhum cliente encontrado" hint="Clientes aparecem aqui a partir dos pedidos." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((c) => (
            <article key={c.phone} className="rounded-2xl border border-cream/10 bg-panel p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold">{c.name}</h3>
                  <p className="text-sm text-sand">{c.phone}</p>
                </div>
                <strong>{money(c.spent)}</strong>
              </div>
              <p className="mt-2 text-sm text-sand">
                {c.orders} {c.orders === 1 ? "pedido" : "pedidos"} · último em{" "}
                {new Date(c.last).toLocaleDateString("pt-BR")}
              </p>
              {(() => {
                const account = state.loyalty.find((a) => a.phone === c.phone.replace(/\D/g, ""));
                const customer = state.accounts.find(
                  (a) => a.phone && a.phone === c.phone.replace(/\D/g, ""),
                );
                return (
                  <>
                    <p className="mt-1 font-bold text-emerald-400">
                      💰 Cashback: {money(account?.balance ?? 0)} · {account?.points ?? 0} pontos
                    </p>
                    {customer && (
                      <p className="mt-1 flex flex-wrap gap-1.5 text-xs font-bold">
                        {[
                          [customer.emailVerified, "✓ E-mail confirmado", "E-mail pendente"],
                          [customer.phoneVerified, "✓ Telefone confirmado", "Telefone pendente"],
                          [Boolean(customer.registrationCompletedAt), "Cadastro completo", "Cadastro incompleto"],
                        ].map(([done, yes, no]) => (
                          <span key={yes as string} className={`rounded-full px-2 py-0.5 ${done ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
                            {done ? yes : no}
                          </span>
                        ))}
                      </p>
                    )}
                  </>
                );
              })()}
              <a
                className={`${btnGhost} mt-3 px-4 py-2 text-sm`}
                target="_blank"
                rel="noreferrer"
                href={`https://wa.me/55${c.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Olá, ${c.name}! Aqui é da Brasa Burger.`)}`}
              >
                Chamar no WhatsApp
              </a>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function Reports({ toast }: { toast: (m: string) => void }) {
  const { state } = useStore();
  const [days, setDays] = useState(30);
  const since = Date.now() - days * 86400000;
  const orders = state.orders.filter((o) => new Date(o.createdAt).getTime() >= since);
  const valid = validOrders(orders);
  const revenue = valid.reduce((s, o) => s + o.total, 0);
  const cancelled = orders.filter((o) => o.status === "cancelado").length;

  const byPayment = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of valid) map.set(o.payment, (map.get(o.payment) ?? 0) + o.total);
    return [...map.entries()];
  }, [valid]);
  const byProduct = useMemo(() => {
    const map = new Map<string, { qty: number; total: number }>();
    for (const o of valid)
      for (const i of o.items) {
        const cur = map.get(i.name) ?? { qty: 0, total: 0 };
        cur.qty += i.qty;
        cur.total += (i.unitPrice + i.extras.reduce((s, e) => s + e.price, 0)) * i.qty;
        map.set(i.name, cur);
      }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
  }, [valid]);
  const byCategory = useMemo(() => {
    const catOf = new Map(state.products.map((p) => [p.id, p.categoryId]));
    const catName = new Map(state.categories.map((c) => [c.id, c.name]));
    const map = new Map<string, number>();
    for (const o of valid)
      for (const i of o.items) {
        const name = catName.get(catOf.get(i.productId) ?? "") ?? "Outros";
        map.set(name, (map.get(name) ?? 0) + (i.unitPrice + i.extras.reduce((s, e) => s + e.price, 0)) * i.qty);
      }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [valid, state.products, state.categories]);

  function exportCsv() {
    const header = "codigo;data;cliente;telefone;tipo;canal;origem;campanha;pagamento;status;subtotal;desconto;cashback;taxa;total;cmv";
    const lines = orders.map((o) =>
      [
        o.code,
        new Date(o.createdAt).toLocaleString("pt-BR"),
        o.customerName,
        o.phone,
        o.mode,
        CHANNEL_LABEL[o.channel ?? "cardapio"],
        o.origin?.label ?? "Direto",
        o.origin?.campaign ?? "",
        o.payment,
        STATUS_LABEL[o.status],
        o.subtotal.toFixed(2).replace(".", ","),
        o.discount.toFixed(2).replace(".", ","),
        (o.cashbackUsed ?? 0).toFixed(2).replace(".", ","),
        o.fee.toFixed(2).replace(".", ","),
        o.total.toFixed(2).replace(".", ","),
        orderCost(o).toFixed(2).replace(".", ","),
      ].join(";"),
    );
    const blob = new Blob(["\uFEFF" + [header, ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `brasa-burger-pedidos-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast("CSV exportado");
  }

  const paymentLabel: Record<string, string> = { pix: "Pix", cartao: "Cartão", dinheiro: "Dinheiro" };
  const cmv = valid.reduce((sum, o) => sum + orderCost(o), 0);
  const byOrigin = useMemo(() => {
    const map = new Map<string, { orders: number; total: number }>();
    for (const o of valid) {
      const key = o.origin?.label ?? "Direto";
      const cur = map.get(key) ?? { orders: 0, total: 0 };
      cur.orders += 1;
      cur.total += o.total;
      map.set(key, cur);
    }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
  }, [valid]);
  const byChannel = useMemo(() => {
    const map = new Map<string, { orders: number; total: number }>();
    for (const o of valid) {
      const key = CHANNEL_LABEL[o.channel ?? "cardapio"];
      const cur = map.get(key) ?? { orders: 0, total: 0 };
      cur.orders += 1;
      cur.total += o.total;
      map.set(key, cur);
    }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
  }, [valid]);
  const byDriver = useMemo(() => {
    const map = new Map<string, { deliveries: number; fees: number }>();
    for (const o of valid) {
      if (!o.driverName) continue;
      const cur = map.get(o.driverName) ?? { deliveries: 0, fees: 0 };
      cur.deliveries += 1;
      cur.fees += o.fee;
      map.set(o.driverName, cur);
    }
    return [...map.entries()].sort((a, b) => b[1].deliveries - a[1].deliveries);
  }, [valid]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className={`${inputCls} sm:max-w-56`} aria-label="Período do relatório">
          <option value={7}>Últimos 7 dias</option>
          <option value={30}>Últimos 30 dias</option>
          <option value={365}>Último ano</option>
        </select>
        <button onClick={exportCsv} className={`${btnPrimary} shrink-0`}>Exportar pedidos (CSV)</button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Faturamento no período" value={money(revenue)} />
        <Stat label="Pedidos válidos" value={String(valid.length)} />
        <Stat label="Ticket médio" value={valid.length ? money(revenue / valid.length) : money(0)} />
        <Stat label="Cancelados" value={String(cancelled)} />
        <Stat label="CMV no período" value={money(cmv)} hint={`Margem bruta de ${revenue > 0 ? (((revenue - cmv) / revenue) * 100).toFixed(0) : 0}%`} />
        <Stat label="Lucro bruto (venda − CMV)" value={money(revenue - cmv)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={cardCls}>
          <h3 className="font-extrabold">📣 Por origem (de onde veio a venda)</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {byOrigin.map(([k, v]) => (
              <li key={k} className="flex justify-between gap-3">
                <span>{k} <span className="text-sand">({v.orders} pedidos)</span></span>
                <strong>{money(v.total)}</strong>
              </li>
            ))}
            {byOrigin.length === 0 && <li className="text-sand">Sem vendas no período.</li>}
          </ul>
        </div>
        <div className={cardCls}>
          <h3 className="font-extrabold">Por canal de pedido</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {byChannel.map(([k, v]) => (
              <li key={k} className="flex justify-between gap-3">
                <span>{k} <span className="text-sand">({v.orders} pedidos)</span></span>
                <strong>{money(v.total)}</strong>
              </li>
            ))}
            {byChannel.length === 0 && <li className="text-sand">Sem vendas no período.</li>}
          </ul>
          <p className="mt-3 text-xs text-sand">
            Integração automática com iFood é passo de produção; aqui os pedidos de
            outros canais são lançados no painel (PDV) para a operação enxergar tudo junto.
          </p>
        </div>
        <div className={cardCls}>
          <h3 className="font-extrabold">🛵 Entregas por entregador</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {byDriver.map(([k, v]) => (
              <li key={k} className="flex justify-between gap-3">
                <span>{k} <span className="text-sand">({v.deliveries} entregas)</span></span>
                <strong>{money(v.fees)} em taxas</strong>
              </li>
            ))}
            {byDriver.length === 0 && <li className="text-sand">Nenhuma entrega atribuída no período.</li>}
          </ul>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={cardCls}>
          <h3 className="font-extrabold">Por forma de pagamento</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {byPayment.map(([k, v]) => (
              <li key={k} className="flex justify-between"><span>{paymentLabel[k] ?? k}</span><strong>{money(v)}</strong></li>
            ))}
            {byPayment.length === 0 && <li className="text-sand">Sem vendas no período.</li>}
          </ul>
        </div>
        <div className={cardCls}>
          <h3 className="font-extrabold">Por categoria</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {byCategory.map(([k, v]) => (
              <li key={k} className="flex justify-between"><span>{k}</span><strong>{money(v)}</strong></li>
            ))}
            {byCategory.length === 0 && <li className="text-sand">Sem vendas no período.</li>}
          </ul>
        </div>
        <div className={cardCls}>
          <h3 className="font-extrabold">Produtos que mais faturam</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {byProduct.slice(0, 8).map(([name, v]) => (
              <li key={name} className="flex justify-between gap-3">
                <span>{name} <span className="text-sand">({v.qty} un.)</span></span>
                <strong>{money(v.total)}</strong>
              </li>
            ))}
            {byProduct.length === 0 && <li className="text-sand">Sem vendas no período.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}

function SettingsSection({ toast }: { toast: (m: string) => void }) {
  const { state, update, resetDemo } = useStore();
  const s = state.settings;
  const patch = (partial: Partial<typeof s>) =>
    update((d) => {
      d.settings = { ...d.settings, ...partial };
      return d;
    });

  return (
    <div className="space-y-5">
      <div className={`${cardCls} grid gap-4 sm:grid-cols-2`}>
        <Field label="Nome da loja">
          <input value={s.storeName} onChange={(e) => patch({ storeName: e.target.value })} className={inputCls} />
        </Field>
        <Field label="WhatsApp da loja (com DDI+DDD)">
          <input value={s.whatsapp} onChange={(e) => patch({ whatsapp: e.target.value.replace(/\D/g, "") })} className={inputCls} inputMode="tel" />
        </Field>
        <Field label="Chave Pix">
          <input value={s.pixKey} onChange={(e) => patch({ pixKey: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Endereço (exibido na loja)">
          <input value={s.address} onChange={(e) => patch({ address: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Tempo estimado padrão">
          <input value={s.etaDefault} onChange={(e) => patch({ etaDefault: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Pedido mínimo padrão (R$)">
          <input type="number" min={0} value={s.minOrderDefault} onChange={(e) => patch({ minOrderDefault: Number(e.target.value) || 0 })} className={inputCls} />
        </Field>
      </div>

      <div className={cardCls}>
        <h3 className="font-extrabold">Abrir / fechar a loja</h3>
        <p className="mt-1 text-sm text-sand">
          Automático segue os horários abaixo. Manual força o estado agora —
          fechada, a loja bloqueia a finalização do pedido.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:max-w-md">
          {(
            [
              ["auto", "Automático"],
              ["open", "Forçar aberta"],
              ["closed", "Forçar fechada"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => { patch({ manualOpen: value }); toast("Configuração salva"); }}
              className={`rounded-xl border px-3 py-2.5 font-extrabold ${s.manualOpen === value ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-2">
          {s.hours.map((h, i) => (
            <div key={h.day} className="flex flex-wrap items-center gap-3 rounded-xl bg-coal px-4 py-2.5">
              <strong className="w-10">{h.day}</strong>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={!h.closed}
                  onChange={(e) =>
                    update((d) => { d.settings.hours[i].closed = !e.target.checked; return d; })
                  }
                  className="h-5 w-5 accent-[#ff7a1a]"
                />
                Aberto
              </label>
              <input
                type="time"
                value={h.open}
                disabled={h.closed}
                aria-label={`Abertura de ${h.day}`}
                onChange={(e) => update((d) => { d.settings.hours[i].open = e.target.value; return d; })}
                className="rounded-lg border border-cream/15 bg-panel px-2.5 py-1.5 disabled:opacity-40"
              />
              <span className="text-sand">às</span>
              <input
                type="time"
                value={h.close}
                disabled={h.closed}
                aria-label={`Fechamento de ${h.day}`}
                onChange={(e) => update((d) => { d.settings.hours[i].close = e.target.value; return d; })}
                className="rounded-lg border border-cream/15 bg-panel px-2.5 py-1.5 disabled:opacity-40"
              />
            </div>
          ))}
        </div>
      </div>

      <div className={`${cardCls} grid gap-5 sm:grid-cols-2`}>
        <div>
          <h3 className="font-extrabold">Formas de pagamento</h3>
          <div className="mt-3 space-y-2.5">
            {(
              [
                ["pix", "Pix"],
                ["cartao", "Cartão na entrega/retirada"],
                ["dinheiro", "Dinheiro (com troco)"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={s.payments[key]}
                  onChange={(e) => patch({ payments: { ...s.payments, [key]: e.target.checked } })}
                  className="h-5 w-5 accent-[#ff7a1a]"
                />
                {label}
              </label>
            ))}
          </div>
        </div>
        <div>
          <h3 className="font-extrabold">Canais de venda</h3>
          <div className="mt-3 space-y-2.5">
            <label className="flex cursor-pointer items-center gap-2 font-semibold">
              <input type="checkbox" checked={s.deliveryEnabled} onChange={(e) => patch({ deliveryEnabled: e.target.checked })} className="h-5 w-5 accent-[#ff7a1a]" />
              Entrega (delivery)
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-semibold">
              <input type="checkbox" checked={s.pickupEnabled} onChange={(e) => patch({ pickupEnabled: e.target.checked })} className="h-5 w-5 accent-[#ff7a1a]" />
              Retirada no balcão
            </label>
          </div>
        </div>
      </div>

      <div className={`${cardCls} grid gap-5 sm:grid-cols-2`}>
        <div>
          <h3 className="font-extrabold">Operação</h3>
          <label className="mt-3 flex cursor-pointer items-start gap-2 font-semibold">
            <input
              type="checkbox"
              checked={s.autoAccept}
              onChange={(e) => { patch({ autoAccept: e.target.checked }); toast("Configuração salva"); }}
              className="mt-0.5 h-5 w-5 accent-[#ff7a1a]"
            />
            <span>
              Aceite automático de pedidos
              <span className="block text-sm font-normal text-sand">
                Pedido novo já entra aceito e em preparo na cozinha, sem precisar confirmar um a um.
              </span>
            </span>
          </label>
          <div className="mt-4 grid gap-3">
            <label className="flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={s.offer.enabled}
                onChange={(e) => patch({ offer: { ...s.offer, enabled: e.target.checked } })}
                className="h-5 w-5 accent-[#ff7a1a]"
              />
              Mostrar oferta do dia com contagem regressiva
            </label>
            <Field label="Título da oferta">
              <input value={s.offer.title} onChange={(e) => patch({ offer: { ...s.offer, title: e.target.value } })} className={inputCls} />
            </Field>
            <Field label="Oferta termina às">
              <input type="time" value={s.offer.endsAtTime} onChange={(e) => patch({ offer: { ...s.offer, endsAtTime: e.target.value } })} className={inputCls} />
            </Field>
            <p className="text-sm text-sand">
              Marque os produtos da oferta em Produtos → Editar → “Oferta do dia”.
            </p>
          </div>
        </div>
        <div>
          <h3 className="font-extrabold">💰 Fidelidade (cashback / pontos)</h3>
          <label className="mt-3 flex cursor-pointer items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={s.loyalty.enabled}
              onChange={(e) => patch({ loyalty: { ...s.loyalty, enabled: e.target.checked } })}
              className="h-5 w-5 accent-[#ff7a1a]"
            />
            Programa de fidelidade ligado
          </label>
          <div className="mt-3 grid gap-3">
            <Field label="Tipo">
              <select
                value={s.loyalty.mode}
                onChange={(e) => patch({ loyalty: { ...s.loyalty, mode: e.target.value as "cashback" | "pontos" } })}
                className={inputCls}
              >
                <option value="cashback">Cashback (% volta como saldo)</option>
                <option value="pontos">Pontos por real gasto</option>
              </select>
            </Field>
            {s.loyalty.mode === "cashback" ? (
              <Field label="Cashback (%)">
                <input
                  type="number" min={0} max={50}
                  value={s.loyalty.cashbackPercent}
                  onChange={(e) => patch({ loyalty: { ...s.loyalty, cashbackPercent: Number(e.target.value) || 0 } })}
                  className={inputCls}
                />
              </Field>
            ) : (
              <>
                <Field label="Pontos por real gasto">
                  <input
                    type="number" min={0}
                    value={s.loyalty.pointsPerReal}
                    onChange={(e) => patch({ loyalty: { ...s.loyalty, pointsPerReal: Number(e.target.value) || 0 } })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Valor de cada ponto (R$)">
                  <input
                    type="number" min={0} step="0.01"
                    value={s.loyalty.pointValue}
                    onChange={(e) => patch({ loyalty: { ...s.loyalty, pointValue: Number(e.target.value) || 0 } })}
                    className={inputCls}
                  />
                </Field>
              </>
            )}
            <p className="text-sm text-sand">
              O cliente ganha ao receber o pedido e usa o saldo como desconto no próximo,
              identificado pelo telefone. Saldos aparecem na aba Clientes.
            </p>
          </div>
        </div>
      </div>

      <div className={cardCls}>
        <h3 className="font-extrabold">Login do cliente com Google</h3>
        <p className="mt-1 text-sm text-sand">
          Cole o <strong className="text-cream">Client ID</strong> do Google
          (termina em <code>.apps.googleusercontent.com</code>) para ativar o
          login real em 1 toque na loja. Sem ele, o cliente entra pelo
          seletor de conta demonstrativo, rotulado como demonstração.
          Crie a credencial em console.cloud.google.com → APIs e serviços →
          Credenciais → ID do cliente OAuth (tipo: aplicativo da Web),
          autorizando a origem do seu domínio. Também dá para definir pela
          variável <code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> na hospedagem.
        </p>
        <div className="mt-3 max-w-xl">
          <Field label="Login com Google — Client ID">
            <input
              value={s.googleClientId ?? ""}
              onChange={(e) => patch({ googleClientId: e.target.value.trim() })}
              placeholder="1234567890-abc123.apps.googleusercontent.com"
              className={inputCls}
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <p className="mt-2 text-sm font-bold">
            {s.googleClientId
              ? /^[\w-]+\.apps\.googleusercontent\.com$/.test(s.googleClientId)
                ? <span className="text-emerald-400">Client ID válido — login real do Google ativo na loja.</span>
                : <span className="text-amber-400">Formato estranho: confira se copiou o Client ID inteiro.</span>
              : <span className="text-sand">Nenhum Client ID: a loja usa o login demonstrativo.</span>}
          </p>
          <p className="mt-1 text-xs text-sand">
            Em produção, o token do Google é validado no servidor antes de
            criar a sessão do cliente — nunca confie só no navegador.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-dashed border-brasa2/40 bg-panel p-5">
        <h3 className="font-extrabold">Dados da demonstração</h3>
        <p className="mt-1 text-sm text-sand">
          Tudo o que você alterou fica salvo apenas neste navegador (sandbox
          por visitante). Restaure para voltar ao estado inicial da demo.
        </p>
        <button
          className={`${btnGhost} mt-3`}
          onClick={() => {
            if (!confirm("Restaurar os dados da demonstração? Suas alterações locais serão apagadas.")) return;
            resetDemo();
            toast("Demonstração restaurada");
          }}
        >
          Restaurar dados da demonstração
        </button>
      </div>
    </div>
  );
}
