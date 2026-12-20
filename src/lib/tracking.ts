"use client";

import type { MarketingSettings, OrderOrigin } from "./types";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
    dataLayer?: Record<string, unknown>[];
    gtag?: (...args: unknown[]) => void;
  }
}

const ORIGIN_KEY = "brasa-burger-origin-v1";

/** Rótulo amigável da origem a partir do utm_source. */
export function originLabel(source?: string, fbclid?: string): string {
  const s = (source ?? "").toLowerCase();
  if (s.includes("meta") || s.includes("facebook") || s === "fb" || fbclid) return "Meta Ads";
  if (s.includes("instagram") || s === "ig") return "Instagram";
  if (s.includes("google") || s === "gads") return "Google";
  if (s.includes("whatsapp") || s === "wa") return "WhatsApp";
  if (s.includes("ifood")) return "iFood";
  if (s.includes("tiktok")) return "TikTok";
  if (!s) return "Direto";
  return source!.charAt(0).toUpperCase() + source!.slice(1);
}

/**
 * Captura UTM/fbclid da URL e guarda na sessão do navegador.
 * Se a URL atual não trouxer UTM, mantém a origem já guardada da sessão.
 */
export function captureOrigin(): OrderOrigin {
  if (typeof window === "undefined") return { label: "Direto" };
  try {
    const params = new URLSearchParams(window.location.search);
    const source = params.get("utm_source") ?? undefined;
    const medium = params.get("utm_medium") ?? undefined;
    const campaign = params.get("utm_campaign") ?? undefined;
    const fbclid = params.get("fbclid") ?? undefined;
    if (source || medium || campaign || fbclid) {
      const origin: OrderOrigin = {
        source,
        medium,
        campaign,
        fbclid,
        label: originLabel(source, fbclid),
      };
      window.sessionStorage.setItem(ORIGIN_KEY, JSON.stringify(origin));
      return origin;
    }
    const saved = window.sessionStorage.getItem(ORIGIN_KEY);
    if (saved) return JSON.parse(saved) as OrderOrigin;
  } catch {
    /* sessão indisponível: segue como direto */
  }
  return { label: "Direto" };
}

export const isValidPixelId = (id: string) => /^\d{5,20}$/.test(id.trim());
export const isValidGtmId = (id: string) => /^GTM-[A-Z0-9]{4,}$/i.test(id.trim());
export const isValidGa4Id = (id: string) => /^G-[A-Z0-9]{4,}$/i.test(id.trim());

let pixelLoadedFor = "";
let gtmLoadedFor = "";
let ga4LoadedFor = "";

/** Injeta os scripts oficiais apenas quando o lojista salva IDs válidos e ligados. */
export function ensureTrackingScripts(marketing: MarketingSettings) {
  if (typeof window === "undefined") return;

  if (marketing.pixelEnabled && isValidPixelId(marketing.pixelId)) {
    const id = marketing.pixelId.trim();
    if (pixelLoadedFor !== id) {
      pixelLoadedFor = id;
      if (!window.fbq) {
        const fbq = function (...args: unknown[]) {
          const queue = (fbq as unknown as { queue: unknown[][] }).queue;
          if ((fbq as unknown as { callMethod?: (...a: unknown[]) => void }).callMethod) {
            (fbq as unknown as { callMethod: (...a: unknown[]) => void }).callMethod(...args);
          } else {
            queue.push(args);
          }
        } as unknown as NonNullable<Window["fbq"]> & { queue: unknown[][]; loaded: boolean; version: string };
        fbq.queue = [];
        fbq.loaded = true;
        fbq.version = "2.0";
        window.fbq = fbq;
        window._fbq = fbq;
        const script = document.createElement("script");
        script.async = true;
        script.src = "https://connect.facebook.net/en_US/fbevents.js";
        document.head.appendChild(script);
      }
      window.fbq("init", id);
    }
  }

  if (marketing.gtmEnabled && isValidGtmId(marketing.gtmId)) {
    const id = marketing.gtmId.trim().toUpperCase();
    if (gtmLoadedFor !== id) {
      gtmLoadedFor = id;
      window.dataLayer = window.dataLayer ?? [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
      document.head.appendChild(script);
    }
  }

  if (marketing.ga4Enabled && isValidGa4Id(marketing.ga4Id)) {
    const id = marketing.ga4Id.trim().toUpperCase();
    if (ga4LoadedFor !== id) {
      ga4LoadedFor = id;
      window.dataLayer = window.dataLayer ?? [];
      window.gtag =
        window.gtag ??
        function (...args: unknown[]) {
          window.dataLayer!.push(args as unknown as Record<string, unknown>);
        };
      window.gtag("js", new Date());
      window.gtag("config", id);
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
      document.head.appendChild(script);
    }
  }
}

export interface TrackParams {
  value?: number;
  currency?: string;
  content_name?: string;
  content_ids?: string[];
  num_items?: number;
  detail?: string;
}

/** Dispara o evento nas plataformas ligadas (Pixel, GTM/dataLayer e GA4). */
export function fireExternalEvent(
  marketing: MarketingSettings,
  name: string,
  params: TrackParams = {},
) {
  if (typeof window === "undefined") return;
  ensureTrackingScripts(marketing);
  const { detail: _detail, ...rest } = params;
  const payload: Record<string, unknown> = { currency: "BRL", ...rest };
  if (marketing.pixelEnabled && isValidPixelId(marketing.pixelId) && window.fbq) {
    window.fbq("track", name, payload);
  }
  if (marketing.gtmEnabled && isValidGtmId(marketing.gtmId)) {
    window.dataLayer = window.dataLayer ?? [];
    window.dataLayer.push({ event: name, ...payload });
  }
  if (marketing.ga4Enabled && isValidGa4Id(marketing.ga4Id) && window.gtag) {
    const gaName =
      name === "Purchase"
        ? "purchase"
        : name === "AddToCart"
          ? "add_to_cart"
          : name === "InitiateCheckout"
            ? "begin_checkout"
            : name === "ViewContent"
              ? "view_item"
              : name === "PageView"
                ? "page_view"
                : name.toLowerCase();
    window.gtag("event", gaName, payload);
  }
}
