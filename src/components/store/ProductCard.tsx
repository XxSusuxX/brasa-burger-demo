"use client";

import React from "react";
import type { Product } from "@/lib/types";
import { BADGE_LABEL, money, productPrice } from "@/lib/types";
import { IconClock, IconFlame, IconHeart } from "./shared";

export default function ProductCard({
  product,
  favorite,
  onToggleFavorite,
  onOpen,
  onQuickAdd,
}: {
  product: Product;
  favorite: boolean;
  onToggleFavorite: () => void;
  onOpen: () => void;
  onQuickAdd: () => void;
}) {
  const soldOut = product.stock <= 0;
  const low = !soldOut && product.stock <= product.minStock;
  const price = productPrice(product);
  const promo = product.promoPrice != null && product.promoPrice < product.price;
  const badge = product.badges?.[0];

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-3xl border border-cream/10 bg-panel transition hover:border-brasa/50">
      <button
        onClick={onOpen}
        className="relative block text-left"
        aria-label={`Ver ${product.name}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          className={`aspect-[4/3] w-full object-cover ${soldOut ? "grayscale" : ""}`}
        />
        {soldOut ? (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-extrabold text-white">
            ESGOTADO
          </span>
        ) : promo ? (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-[#062b16]">
            {product.offerOfDay ? "OFERTA DO DIA" : "PROMOÇÃO"}
          </span>
        ) : badge ? (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-brasa px-2.5 py-1 text-[11px] font-extrabold text-[#1c1005]">
            {BADGE_LABEL[badge]}
          </span>
        ) : low ? (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-extrabold text-[#1c1005]">
            Últimas {product.stock} un.
          </span>
        ) : null}
      </button>

      <button
        onClick={onToggleFavorite}
        aria-label={favorite ? `Remover ${product.name} dos favoritos` : `Favoritar ${product.name}`}
        aria-pressed={favorite}
        className={`absolute right-2.5 top-2.5 grid h-9 w-9 place-items-center rounded-full shadow-lg transition ${
          favorite
            ? "bg-red-500 text-white"
            : "bg-coal/70 text-cream backdrop-blur hover:text-red-400"
        }`}
      >
        <IconHeart filled={favorite} className="h-[18px] w-[18px]" />
      </button>

      <div className="flex flex-1 flex-col gap-1 p-3.5 sm:p-4">
        <button onClick={onOpen} className="text-left">
          <h3 className="font-extrabold leading-snug">{product.name}</h3>
        </button>
        {(product.kcal != null || product.prepMinutes != null) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold text-sand">
            {product.kcal != null && (
              <span className="inline-flex items-center gap-1">
                <IconFlame className="h-3.5 w-3.5 shrink-0 text-brasa2" /> <span className="whitespace-nowrap">{product.kcal} kcal</span>
              </span>
            )}
            {product.prepMinutes != null && (
              <span className="inline-flex items-center gap-1">
                <IconClock className="h-3.5 w-3.5 shrink-0 text-brasa2" /> <span className="whitespace-nowrap">{product.prepMinutes} min</span>
              </span>
            )}
            {low && !soldOut && (
              <span className="font-bold text-amber-400">Últimas {product.stock} un.</span>
            )}
          </p>
        )}
        <p className="line-clamp-2 flex-1 text-[13px] leading-snug text-sand">
          {product.description}
        </p>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div className="leading-tight">
            {promo && (
              <span className="block text-xs text-sand line-through">{money(product.price)}</span>
            )}
            <span className="text-[17px] font-black">{money(price)}</span>
          </div>
          <button
            onClick={onQuickAdd}
            disabled={soldOut}
            aria-label={soldOut ? `${product.name} esgotado` : `Adicionar ${product.name} ao pedido`}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brasa text-xl font-black leading-none text-[#1c1005] shadow-lg transition hover:bg-brasa2 disabled:cursor-not-allowed disabled:bg-cream/10 disabled:text-sand disabled:shadow-none"
          >
            +
          </button>
        </div>
      </div>
    </article>
  );
}
