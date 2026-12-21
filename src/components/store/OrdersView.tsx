"use client";

import React, { useState } from "react";
import { useStore } from "@/lib/store";
import { accountOrders, currentAccount, digits } from "@/lib/account";
import type { Order } from "@/lib/types";
import { STATUS_FLOW, STATUS_LABEL, money } from "@/lib/types";
import { EmptyState, btnGhost, btnPrimary, inputCls } from "../ui";
import { GoogleLoginButton } from "./LoginModal";
import { IconReceipt, IconStar } from "./shared";

export default function OrdersView({
  toast,
  onLogin,
  onRepeat,
  onGoMenu,
}: {
  toast: (msg: string) => void;
  onLogin: () => void;
  onRepeat: (order: Order) => void;
  onGoMenu: () => void;
}) {
  const { state } = useStore();
  const account = currentAccount(state);
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [foundId, setFoundId] = useState<string | null | "none">(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const history = account ? accountOrders(state, account) : [];
  const found =
    foundId && foundId !== "none"
      ? state.orders.find((o) => o.id === foundId) ?? null
      : null;

  function search() {
    const order = state.orders.find(
      (o) =>
        o.code.toUpperCase() === code.trim().toUpperCase() &&
        digits(o.phone) === digits(phone),
    );
    setFoundId(order ? order.id : "none");
    if (!order) toast("Pedido não encontrado com esse código e telefone");
  }

  return (
    <section className="mx-auto w-full max-w-4xl px-4 pb-6 pt-6 sm:px-6">
      <p className="text-xs font-extrabold tracking-[0.22em] text-brasa">PEDIDOS</p>
      <h2 className="mt-1 text-3xl font-black">Onde está meu pedido?</h2>

      {account ? (
        <>
          <p className="mt-1 text-sand">
            Histórico da sua conta — acompanhe e repita em 1 toque, sem guardar código.
          </p>
          {history.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                title="Você ainda não fez pedidos"
                hint="Quando pedir logado, o histórico aparece aqui."
              />
              <button onClick={onGoMenu} className={`${btnPrimary} mt-4`}>
                Ver cardápio
              </button>
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              {history.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  expanded={expandedId === order.id}
                  onToggle={() => setExpandedId(expandedId === order.id ? null : order.id)}
                  onRepeat={() => onRepeat(order)}
                  toast={toast}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="mt-5 rounded-3xl border border-cream/10 bg-panel p-5">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brasa/15 text-brasa2">
              <IconReceipt />
            </span>
            <div>
              <h3 className="font-extrabold">Entre para ver seus pedidos</h3>
              <p className="text-sm text-sand">
                Com a conta, o histórico e o repetir pedido ficam em 1 toque.
                Sem conta, acompanhe pelo código aqui embaixo.
              </p>
            </div>
          </div>
          <GoogleLoginButton onClick={onLogin} className="mt-4 w-full sm:w-auto" />
        </div>
      )}

      <div className="mt-8 rounded-3xl border border-cream/10 bg-panel p-5">
        <h3 className="font-extrabold">Acompanhar por código</h3>
        <p className="mt-1 text-sm text-sand">
          Informe o código da confirmação e o telefone do pedido. Dica da demo:{" "}
          <strong className="text-cream">BB-DEMO01</strong> com{" "}
          <strong className="text-cream">44999990001</strong>.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Código (ex.: BB-ABC123)" className={inputCls} aria-label="Código do pedido" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Telefone com DDD" className={inputCls} aria-label="Telefone do pedido" inputMode="tel" />
          <button onClick={search} className={`${btnPrimary} shrink-0`}>Buscar</button>
        </div>
        {foundId === "none" && (
          <div className="mt-5">
            <EmptyState title="Pedido não encontrado" hint="Confira o código e o telefone exatamente como foram usados no pedido." />
          </div>
        )}
        {found && (
          <div className="mt-5">
            <OrderCard order={found} expanded onToggle={() => setFoundId(null)} onRepeat={() => onRepeat(found)} toast={toast} />
          </div>
        )}
      </div>
    </section>
  );
}

function OrderCard({
  order,
  expanded,
  onToggle,
  onRepeat,
  toast,
}: {
  order: Order;
  expanded: boolean;
  onToggle: () => void;
  onRepeat: () => void;
  toast: (msg: string) => void;
}) {
  const { state, update, track } = useStore();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const live = state.orders.find((o) => o.id === order.id) ?? order;
  const active = live.status !== "entregue" && live.status !== "cancelado";

  return (
    <article className={`rounded-3xl border bg-panel p-5 ${active ? "border-brasa/50" : "border-cream/10"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-extrabold">
            Pedido {live.code}
            <span
              className={`ml-2.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                live.status === "cancelado"
                  ? "bg-red-500/15 text-red-400"
                  : live.status === "entregue"
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "bg-brasa/15 text-brasa2"
              }`}
            >
              {STATUS_LABEL[live.status].toUpperCase()}
            </span>
          </h3>
          <p className="mt-1 text-sm text-sand">
            {new Date(live.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}{" "}
            · {live.items.reduce((s, i) => s + i.qty, 0)} itens ·{" "}
            {live.mode === "entrega" ? `Entrega — ${live.zoneName ?? ""}` : live.mode === "mesa" ? `Mesa ${live.tableNumber ?? ""}` : "Retirada"}
          </p>
          <p className="mt-1 line-clamp-1 text-sm text-sand">
            {live.items.map((i) => `${i.qty}× ${i.name}`).join(" · ")}
          </p>
        </div>
        <strong className="text-lg font-black">{money(live.total)}</strong>
      </div>

      <div className="mt-4 flex flex-wrap gap-2.5">
        <button onClick={onToggle} className={btnGhost} aria-expanded={expanded}>
          {expanded ? "Fechar detalhes" : active ? "Acompanhar" : "Ver detalhes"}
        </button>
        {live.status !== "cancelado" && (
          <button onClick={onRepeat} className={btnPrimary}>
            Repetir pedido
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-5 border-t border-cream/10 pt-5">
          <ul className="space-y-1 text-sm text-sand">
            {live.items.map((i, idx) => (
              <li key={idx}>
                {i.qty}× {i.name}
                {i.extras.length > 0 && ` (+ ${i.extras.map((e) => e.name).join(", ")})`}
                {i.point && ` · ${i.point}`}
                {i.obs && ` · ${i.obs}`}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-sand">
            Pagamento: {live.payment === "pix" ? "Pix" : live.payment === "cartao" ? "Cartão" : "Dinheiro"}
            {live.address && <> · {live.address}</>}
          </p>

          {live.scheduledFor && active && (
            <p className="mt-3 rounded-xl bg-brasa/10 px-4 py-3 font-bold text-brasa2">
              Agendado para {new Date(live.scheduledFor).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
            </p>
          )}
          {live.driverName && live.mode === "entrega" && live.status !== "cancelado" && (
            <p className="mt-3 rounded-xl bg-panel2 px-4 py-3 font-bold">
              Entregador: {live.driverName}
              {live.status === "saiu" ? " — já saiu com seu pedido!" : ""}
            </p>
          )}

          {live.status === "cancelado" ? (
            <p className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 font-bold text-red-300">
              Este pedido foi cancelado. Se foi engano, fale com a loja pelo WhatsApp.
            </p>
          ) : (
            <ol className="mt-5 grid gap-3 sm:grid-cols-5">
              {STATUS_FLOW.map((status, idx) => {
                const current = STATUS_FLOW.indexOf(live.status);
                const done = idx <= current;
                return (
                  <li key={status} className="flex items-center gap-2.5 sm:flex-col sm:text-center">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 font-black ${done ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/20 text-sand"}`}>
                      {done ? "✓" : idx + 1}
                    </span>
                    <span className={`text-sm font-bold ${done ? "text-cream" : "text-sand"}`}>
                      {status === "saiu"
                        ? live.mode === "entrega" ? "Saiu para entrega" : "Pronto para retirar"
                        : STATUS_LABEL[status]}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {live.status === "entregue" &&
            (live.rating ? (
              <p className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 font-bold text-emerald-300">
                <IconStar filled className="text-brasa2" />
                Você avaliou com {live.rating.stars} {live.rating.stars === 1 ? "estrela" : "estrelas"}. Obrigado!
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
                      aria-checked={stars === n}
                      role="radio"
                      className={`transition ${n <= stars ? "text-brasa2" : "text-cream/25 hover:text-brasa2"}`}
                    >
                      <IconStar filled={n <= stars} className="h-8 w-8" />
                    </button>
                  ))}
                </div>
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Conta pra gente (opcional)…" className={`${inputCls} mt-3`} />
                <button
                  className={`${btnPrimary} mt-3`}
                  disabled={stars === 0}
                  onClick={() => {
                    update((draft) => {
                      const o = draft.orders.find((x) => x.id === live.id);
                      if (o) o.rating = { stars, comment: comment.trim() || undefined, at: new Date().toISOString() };
                      return draft;
                    });
                    toast("Avaliação enviada. Obrigado!");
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
    </article>
  );
}
