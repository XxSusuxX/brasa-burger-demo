"use client";

import React from "react";
import type { CustomerAccount } from "@/lib/types";
import { initialsOf } from "@/lib/types";

export interface CartLine {
  key: string;
  productId: string;
  qty: number;
  extraIds: string[];
  point?: string;
  obs?: string;
}

export type StoreView = "inicio" | "cardapio" | "pedidos" | "conta";

type IconProps = { className?: string };

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  viewBox: "0 0 24 24",
  width: 24,
  height: 24,
  "aria-hidden": true,
};

export const IconHome = ({ className = "h-6 w-6" }: IconProps) => (
  <svg {...base} className={className}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9.5 21v-6h5v6" /></svg>
);
export const IconMenu = ({ className = "h-6 w-6" }: IconProps) => (
  <svg {...base} className={className}><path d="M4 6h16M4 12h16M4 18h10" /></svg>
);
export const IconReceipt = ({ className = "h-6 w-6" }: IconProps) => (
  <svg {...base} className={className}><path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z" /><path d="M9 8h6M9 12h6" /></svg>
);
export const IconUser = ({ className = "h-6 w-6" }: IconProps) => (
  <svg {...base} className={className}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
);
export const IconCart = ({ className = "h-6 w-6" }: IconProps) => (
  <svg {...base} className={className}><circle cx="9" cy="20" r="1.6" /><circle cx="17" cy="20" r="1.6" /><path d="M3 3h2l2.4 12.2a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20 7H6" /></svg>
);
export const IconSearch = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={className}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></svg>
);
export const IconHeart = ({ className = "h-5 w-5", filled }: IconProps & { filled?: boolean }) => (
  <svg {...base} fill={filled ? "currentColor" : "none"} className={className}><path d="M12 20.5C7 16.5 3.5 13.3 3.5 9.6 3.5 7 5.5 5 8 5c1.7 0 3.2.9 4 2.3C12.8 5.9 14.3 5 16 5c2.5 0 4.5 2 4.5 4.6 0 3.7-3.5 6.9-8.5 10.9z" /></svg>
);
export const IconFlame = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...base} className={className}><path d="M12 3c1 3-2 4.5-2 7a4 4 0 0 0 8 0c0-1.5-.5-2.5-1.2-3.8C15.6 8 15 9 14 9.5 14.5 7 13.5 4.5 12 3z" /><path d="M6.5 13.5A6 6 0 1 0 12 21a6 6 0 0 0 5.5-7.5" /></svg>
);
export const IconClock = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...base} className={className}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></svg>
);
export const IconPin = ({ className = "h-4 w-4" }: IconProps) => (
  <svg {...base} className={className}><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z" /><circle cx="12" cy="10" r="2.6" /></svg>
);
export const IconBack = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={className}><path d="m14.5 5.5-6.5 6.5 6.5 6.5" /></svg>
);
export const IconStar = ({ className = "h-4 w-4", filled }: IconProps & { filled?: boolean }) => (
  <svg {...base} fill={filled ? "currentColor" : "none"} className={className}><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" /></svg>
);
export const IconWallet = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={className}><path d="M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2" /><path d="M3 7v11a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z" /><circle cx="16.5" cy="14.5" r="1.2" fill="currentColor" stroke="none" /></svg>
);

/** Ícone por categoria (pelo nome), no espírito dos chips da referência. */
export function CategoryIcon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  const n = name.toLowerCase();
  if (/burger|lanche|sandu/.test(n))
    return (<svg {...base} className={className}><path d="M4 10a8 5 0 0 1 16 0z" /><path d="M3 14h18" /><path d="M4 18a8 3.5 0 0 0 16 0z" /></svg>);
  if (/combo|promo/.test(n))
    return (<svg {...base} className={className}><path d="M4 8h16l-1.5 12h-13z" /><path d="M8 8a4 4 0 0 1 8 0" /></svg>);
  if (/bebida|suco|shake|refri/.test(n))
    return (<svg {...base} className={className}><path d="M6 4h12l-1.5 17h-9z" /><path d="M13 4l2.5-2" /><path d="M6.8 10h10.4" /></svg>);
  if (/sobremesa|doce|brownie/.test(n))
    return (<svg {...base} className={className}><path d="M5 11h14l-2 9H7z" /><path d="M12 11a4 4 0 1 1 4-4" /><path d="M8 11a4 4 0 0 1 3.5-6" /></svg>);
  if (/acompanhamento|fritas|porç/.test(n))
    return (<svg {...base} className={className}><path d="M6 10h12l-1.5 11h-9z" /><path d="M9 10V4M12 10V3M15 10V5" /></svg>);
  if (/favorit/.test(n)) return <IconHeart className={className} />;
  return (<svg {...base} className={className}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /></svg>);
}

/** Logo "G" do Google (SVG oficial multicolorido, uso no botão de login). */
export function GoogleG({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" width={20} height={20} className={className} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

export function Avatar({
  account,
  size = "h-10 w-10 text-sm",
}: {
  account: CustomerAccount;
  size?: string;
}) {
  if (account.photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={account.photo} alt={account.name} className={`${size} shrink-0 rounded-full object-cover`} referrerPolicy="no-referrer" />
    );
  }
  return (
    <span
      aria-hidden
      className={`${size} grid shrink-0 place-items-center rounded-full bg-brasa font-black text-[#1c1005]`}
    >
      {initialsOf(account.name)}
    </span>
  );
}

export const POINTS = ["Mal passado", "Ao ponto", "Bem passado"];
