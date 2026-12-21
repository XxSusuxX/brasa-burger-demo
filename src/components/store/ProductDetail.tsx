"use client";

import React, { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import type { Product } from "@/lib/types";
import { BADGE_LABEL, money, productPrice } from "@/lib/types";
import { Field, btnPrimary, inputCls } from "../ui";
import { IconBack, IconClock, IconFlame, IconHeart, POINTS, type CartLine } from "./shared";

/**
 * Detalhe do produto em tela cheia no mobile (padrão da referência):
 * imagem grande, voltar/favoritar flutuantes, personalizar e botão fixo.
 * No desktop vira uma folha centralizada.
 */
export default function ProductDetail({
  product,
  alreadyInCart,
  favorite,
  onToggleFavorite,
  onClose,
  onAdd,
}: {
  product: Product;
  alreadyInCart: number;
  favorite: boolean;
  onToggleFavorite: () => void;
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
  const promo = product.promoPrice != null && product.promoPrice < product.price;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/70 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      onClick={onClose}
    >
      <div
        className="flex max-h-[100dvh] w-full flex-col overflow-hidden bg-coal sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-3xl sm:border sm:border-cream/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-1 overflow-y-auto">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={product.image}
              alt={product.name}
              className="h-[38dvh] w-full object-cover sm:h-72"
            />
            <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
              <button
                onClick={onClose}
                aria-label="Voltar"
                className="grid h-11 w-11 place-items-center rounded-full bg-cream text-coal shadow-xl transition hover:bg-brasa2"
              >
                <IconBack />
              </button>
              <span className="rounded-full bg-coal/60 px-4 py-2 text-sm font-extrabold text-cream backdrop-blur">
                Detalhes
              </span>
              <button
                onClick={onToggleFavorite}
                aria-label={favorite ? "Remover dos favoritos" : "Favoritar"}
                aria-pressed={favorite}
                className={`grid h-11 w-11 place-items-center rounded-full shadow-xl transition ${
                  favorite ? "bg-red-500 text-white" : "bg-cream text-coal hover:text-red-500"
                }`}
              >
                <IconHeart filled={favorite} />
              </button>
            </div>
            {promo && (
              <span className="absolute bottom-4 left-4 rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-[#062b16]">
                {product.offerOfDay ? "OFERTA DO DIA" : "PROMOÇÃO"}
              </span>
            )}
          </div>

          <div className="px-5 pb-6 pt-5 sm:px-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-2xl font-black leading-tight">{product.name}</h2>
                <p className="mt-1 text-sand">
                  {promo && <span className="mr-2 line-through">{money(product.price)}</span>}
                  <strong className="text-lg text-cream">{money(productPrice(product))}</strong>
                </p>
              </div>
              {(product.badges?.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {product.badges!.map((b) => (
                    <span key={b} className="rounded-full bg-brasa/15 px-3 py-1 text-xs font-extrabold text-brasa2">
                      {BADGE_LABEL[b]}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-y border-cream/10 py-3 text-sm font-semibold text-sand">
              {product.prepMinutes != null && (
                <span className="inline-flex items-center gap-1.5">
                  <IconClock className="h-4 w-4 text-brasa2" /> Preparo {product.prepMinutes} min
                </span>
              )}
              {product.kcal != null && (
                <span className="inline-flex items-center gap-1.5">
                  <IconFlame className="h-4 w-4 text-brasa2" /> {product.kcal} kcal
                </span>
              )}
              <span>
                Estoque: <strong className="text-cream">{product.stock} un.</strong>
                {alreadyInCart > 0 && ` (${alreadyInCart} já no pedido)`}
              </span>
            </div>

            <h3 className="mt-5 font-extrabold">Descrição</h3>
            <p className="mt-1 leading-relaxed text-sand">{product.description}</p>

            {(product.meatPoint || extras.length > 0) && (
              <h3 className="mt-6 font-extrabold">Personalizar</h3>
            )}

            {product.meatPoint && (
              <div className="mt-3">
                <span className="mb-2 block text-sm font-semibold text-sand">Ponto da carne</span>
                <div className="flex flex-wrap gap-2">
                  {POINTS.map((p) => (
                    <button
                      key={p}
                      onClick={() => setPoint(p)}
                      aria-pressed={point === p}
                      className={`rounded-full border px-4 py-2 font-bold transition ${
                        point === p
                          ? "border-brasa bg-brasa text-[#1c1005]"
                          : "border-cream/15 text-sand hover:border-brasa"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {extras.length > 0 && (
              <div className="mt-4">
                <span className="mb-2 block text-sm font-semibold text-sand">Adicionais</span>
                <div className="space-y-2">
                  {extras.map((e) => {
                    const checked = selected.includes(e.id);
                    return (
                      <label
                        key={e.id}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition ${
                          checked ? "border-brasa bg-brasa/10" : "border-cream/10 bg-panel"
                        }`}
                      >
                        <span className="flex items-center gap-3 font-semibold">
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
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-cream/10 bg-panel px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7">
          <div className="flex items-center gap-2.5">
            <button
              aria-label="Diminuir quantidade"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="grid h-11 w-11 place-items-center rounded-full border border-cream/20 text-xl font-black"
            >
              −
            </button>
            <strong className="min-w-6 text-center" aria-live="polite">{qty}</strong>
            <button
              aria-label="Aumentar quantidade"
              onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
              disabled={qty >= maxQty}
              className="grid h-11 w-11 place-items-center rounded-full bg-cream text-xl font-black text-coal disabled:opacity-30"
            >
              +
            </button>
          </div>
          <button
            className={`${btnPrimary} flex-1 py-3.5 text-base`}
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
            {maxQty === 0 ? "Sem estoque" : `Adicionar • ${money(unit * qty)}`}
          </button>
        </div>
        {maxQty === 0 && product.stock > 0 && (
          <p className="bg-panel px-5 pb-3 text-center text-sm text-red-400">
            Você já colocou todo o estoque disponível deste item no pedido.
          </p>
        )}
      </div>
    </div>
  );
}
