"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { isValidGa4Id, isValidGtmId, isValidPixelId, originLabel } from "@/lib/tracking";
import type { MarketingSettings } from "@/lib/types";
import { money } from "@/lib/types";
import { EmptyState, Field, btnGhost, btnPrimary, cardCls, inputCls } from "./ui";

/* ------------------------------------------------------------------ */
/* Ajudantes                                                           */
/* ------------------------------------------------------------------ */

const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const formatWhen = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const percent = (part: number, total: number) => {
  if (!total || total <= 0) return "—";
  const value = (part / total) * 100;
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
};

const EVENT_LABEL: Record<string, string> = {
  PageView: "Visita ao cardápio",
  ViewContent: "Viu um produto",
  AddToCart: "Adicionou ao carrinho",
  InitiateCheckout: "Foi para o checkout",
  Purchase: "Compra concluída",
  Contact: "Clique de contato (WhatsApp)",
};

const PIXEL_EVENTS: { name: string; plain: string }[] = [
  { name: "PageView", plain: "a pessoa abriu o cardápio" },
  { name: "ViewContent", plain: "a pessoa viu os detalhes de um produto" },
  { name: "AddToCart", plain: "a pessoa colocou um item no carrinho" },
  { name: "InitiateCheckout", plain: "a pessoa começou a finalizar o pedido" },
  { name: "Purchase", plain: "o pedido foi concluído, com o valor da compra" },
  { name: "Contact", plain: "a pessoa clicou para falar no WhatsApp" },
];

function DemoBadge() {
  return (
    <span className="shrink-0 rounded-full border border-brasa/40 bg-brasa/10 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-brasa2">
      demo
    </span>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${
        checked ? "bg-brasa" : "bg-cream/20"
      }`}
    >
      <span
        className={`absolute top-1 h-5 w-5 rounded-full bg-cream shadow transition-all ${
          checked ? "left-6" : "left-1"
        }`}
      />
    </button>
  );
}

type StatusKind = "on" | "off" | "invalid";

function StatusPill({ kind, text }: { kind: StatusKind; text: string }) {
  const cls =
    kind === "on"
      ? "bg-emerald-500/15 text-emerald-400"
      : kind === "invalid"
        ? "bg-red-500/15 text-red-400"
        : "bg-cream/10 text-sand";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${cls}`}>
      <span aria-hidden="true">●</span>
      {text}
    </span>
  );
}

function statusOf(enabled: boolean, id: string, valid: (id: string) => boolean): StatusKind {
  if (id.trim() !== "" && !valid(id)) return "invalid";
  if (!enabled) return "off";
  if (!valid(id)) return "invalid";
  return "on";
}

const STATUS_TEXT: Record<StatusKind, string> = {
  on: "Ligado e válido",
  off: "Desligado",
  invalid: "ID inválido",
};

/* ------------------------------------------------------------------ */
/* Aba Marketing                                                       */
/* ------------------------------------------------------------------ */

export function Marketing({ toast }: { toast: (m: string) => void }) {
  const { state, update } = useStore();
  const saved = state.settings.marketing;

  const [form, setForm] = useState<MarketingSettings>(saved);
  const formRef = useRef(form);
  formRef.current = form;
  const savedKey = JSON.stringify(saved);
  const prevSavedKey = useRef(savedKey);

  // Se o estado salvo mudar por fora (hidratação/reset) e não houver edição
  // pendente, o formulário acompanha.
  useEffect(() => {
    const prev = prevSavedKey.current;
    if (savedKey !== prev) {
      if (JSON.stringify(formRef.current) === prev) {
        setForm(JSON.parse(savedKey) as MarketingSettings);
      }
      prevSavedKey.current = savedKey;
    }
  }, [savedKey]);

  const dirty = JSON.stringify(form) !== savedKey;
  const set = <K extends keyof MarketingSettings>(key: K, value: MarketingSettings[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  /* URL base da loja (só no navegador, para não divergir do SSR) */
  const [baseUrl, setBaseUrl] = useState("");
  useEffect(() => {
    setBaseUrl(window.location.origin + window.location.pathname);
  }, []);

  const copyText = async (text: string, input?: HTMLInputElement | null) => {
    try {
      await navigator.clipboard.writeText(text);
      toast("Link copiado! É só colar onde quiser.");
      return;
    } catch {
      /* clipboard indisponível: tenta selecionar o campo */
    }
    if (input) {
      input.focus();
      input.select();
      try {
        if (document.execCommand("copy")) {
          toast("Link copiado! É só colar onde quiser.");
          return;
        }
      } catch {
        /* segue para o aviso manual */
      }
    }
    toast("Não consegui copiar sozinho — selecione o link e copie manualmente.");
  };

  /* ---------------- Pixel / Google: validação e salvar ---------------- */

  const pixelStatus = statusOf(form.pixelEnabled, form.pixelId, isValidPixelId);
  const gtmStatus = statusOf(form.gtmEnabled, form.gtmId, isValidGtmId);
  const ga4Status = statusOf(form.ga4Enabled, form.ga4Id, isValidGa4Id);

  const pixelError =
    form.pixelId.trim() !== "" && !isValidPixelId(form.pixelId)
      ? "Esse ID não parece certo: o Pixel ID tem só números (ex.: 123456789012345). Confira no Gerenciador de Eventos."
      : form.pixelEnabled && form.pixelId.trim() === ""
        ? "Cole o Pixel ID para ligar a medição, ou desligue a chave."
        : null;

  const gtmError =
    form.gtmId.trim() !== "" && !isValidGtmId(form.gtmId)
      ? "Esse ID não parece certo: o do Tag Manager começa com GTM- (ex.: GTM-ABC1234)."
      : form.gtmEnabled && form.gtmId.trim() === ""
        ? "Cole o ID do Tag Manager para ligar, ou desligue a chave."
        : null;

  const ga4Error =
    form.ga4Id.trim() !== "" && !isValidGa4Id(form.ga4Id)
      ? "Esse ID não parece certo: o do GA4 começa com G- (ex.: G-ABC123XYZ)."
      : form.ga4Enabled && form.ga4Id.trim() === ""
        ? "Cole o ID do GA4 para ligar, ou desligue a chave."
        : null;

  const savePixel = () => {
    if (form.pixelEnabled && !isValidPixelId(form.pixelId)) {
      toast("Confira o Pixel ID antes de salvar: ele tem só números.");
      return;
    }
    const pixelId = form.pixelId.trim();
    update((draft) => {
      draft.settings.marketing.pixelId = pixelId;
      draft.settings.marketing.pixelEnabled = form.pixelEnabled;
      return draft;
    });
    set("pixelId", pixelId);
    toast(
      form.pixelEnabled
        ? "Meta Pixel ligado! Os eventos já começam a ser medidos."
        : "Meta Pixel salvo e desligado.",
    );
  };

  const saveGoogle = () => {
    if (form.gtmEnabled && !isValidGtmId(form.gtmId)) {
      toast("Confira o ID do Tag Manager antes de salvar: ele começa com GTM-.");
      return;
    }
    if (form.ga4Enabled && !isValidGa4Id(form.ga4Id)) {
      toast("Confira o ID do GA4 antes de salvar: ele começa com G-.");
      return;
    }
    const gtmId = form.gtmId.trim().toUpperCase();
    const ga4Id = form.ga4Id.trim().toUpperCase();
    update((draft) => {
      draft.settings.marketing.gtmId = gtmId;
      draft.settings.marketing.gtmEnabled = form.gtmEnabled;
      draft.settings.marketing.ga4Id = ga4Id;
      draft.settings.marketing.ga4Enabled = form.ga4Enabled;
      return draft;
    });
    setForm((prev) => ({ ...prev, gtmId, ga4Id }));
    toast("Google salvo! Tag Manager e GA4 atualizados.");
  };

  /* ---------------- Eventos e funil ---------------- */

  const recentEvents = useMemo(
    () =>
      [...state.events]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 30),
    [state.events],
  );

  const funnel = useMemo(() => {
    const real = state.events.filter((e) => !e.demo);
    const count = (name: string) => real.filter((e) => e.name === name).length;
    const seed = state.funnelSeed;
    return [
      {
        label: "Visitas ao cardápio",
        event: "PageView",
        demo: seed.visits,
        real: count("PageView"),
      },
      {
        label: "Adicionaram ao carrinho",
        event: "AddToCart",
        demo: seed.carts,
        real: count("AddToCart"),
      },
      {
        label: "Foram ao checkout",
        event: "InitiateCheckout",
        demo: seed.checkouts,
        real: count("InitiateCheckout"),
      },
      {
        label: "Compraram",
        event: "Purchase",
        demo: seed.purchases,
        real: count("Purchase"),
      },
    ].map((step) => ({ ...step, total: step.demo + step.real }));
  }, [state.events, state.funnelSeed]);

  const funnelMax = Math.max(1, ...funnel.map((s) => s.total));

  /* ---------------- Origem dos pedidos ---------------- */

  const originRows = useMemo(() => {
    const map = new Map<string, { label: string; orders: number; revenue: number }>();
    for (const order of state.orders) {
      if (order.status === "cancelado") continue;
      const label = order.origin?.label?.trim() || "Direto";
      const row = map.get(label) ?? { label, orders: 0, revenue: 0 };
      row.orders += 1;
      row.revenue += order.total;
      map.set(label, row);
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  }, [state.orders]);

  const originMaxRevenue = Math.max(1, ...originRows.map((r) => r.revenue));

  /* ---------------- Gerador de link de campanha ---------------- */

  const [sourcePreset, setSourcePreset] = useState("meta");
  const [sourceCustom, setSourceCustom] = useState("");
  const [medium, setMedium] = useState("cpc");
  const [campaign, setCampaign] = useState("promo-fim-de-semana");
  const campaignInputRef = useRef<HTMLInputElement>(null);

  const source = slugify(sourcePreset === "outra" ? sourceCustom : sourcePreset);
  const campaignSlug = slugify(campaign);
  const campaignLink = useMemo(() => {
    const params = new URLSearchParams();
    if (source) params.set("utm_source", source);
    if (medium) params.set("utm_medium", medium);
    if (campaignSlug) params.set("utm_campaign", campaignSlug);
    const query = params.toString();
    return `${baseUrl || "/"}${query ? `?${query}` : ""}`;
  }, [baseUrl, source, medium, campaignSlug]);

  /* ---------------- QR de mesa ---------------- */

  const [tableNumber, setTableNumber] = useState("1");
  const [qrError, setQrError] = useState(false);
  const qrInputRef = useRef<HTMLInputElement>(null);

  const tableValid = /^\d+$/.test(tableNumber.trim()) && Number(tableNumber) > 0;
  const tableLink = tableValid ? `${baseUrl || "/"}?mesa=${Number(tableNumber)}` : "";
  const qrSrc = tableLink
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(tableLink)}`
    : "";

  useEffect(() => {
    setQrError(false);
  }, [qrSrc]);

  const printQr = () => {
    if (!tableValid) {
      toast("Informe o número da mesa para imprimir o QR.");
      return;
    }
    const win = window.open("", "_blank", "width=420,height=560");
    if (!win) {
      toast("O navegador bloqueou a janela de impressão — permita pop-ups e tente de novo.");
      return;
    }
    const mesa = Number(tableNumber);
    win.document.write(`<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Mesa ${mesa} — Brasa Burger</title>
<style>body{font-family:system-ui,sans-serif;text-align:center;padding:32px;color:#1c1005}
h1{font-size:28px;margin:0 0 4px}p{margin:6px 0;color:#444;word-break:break-all}
img{width:260px;height:260px;margin:16px auto;display:block}</style></head>
<body><h1>Brasa Burger</h1><p><strong>Mesa ${mesa}</strong></p>
<p>Aponte a câmera do celular e peça sem sair da mesa.</p>
<img src="${qrSrc}" alt="QR Code da mesa ${mesa}">
<p>${tableLink}</p>
<script>window.onload=function(){window.focus();window.print();};</script>
</body></html>`);
    win.document.close();
  };

  /* ---------------- Carrinhos abandonados ---------------- */

  const removeAbandoned = (id: string) => {
    update((draft) => {
      draft.abandonedCarts = draft.abandonedCarts.filter((c) => c.id !== id);
      return draft;
    });
    toast("Carrinho removido da lista.");
  };

  const whatsappLink = (name: string, phone: string, summary: string, total: number) => {
    const digits = phone.replace(/\D/g, "");
    const full = digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
    const firstName = name.trim().split(/\s+/)[0] || "tudo bem";
    const message =
      `Olá, ${firstName}! Aqui é da Brasa Burger. Vi que você montou um pedido ` +
      `(${summary}) no total de ${money(total)} e não finalizou. ` +
      `Quer que eu feche esse pedido para você agora?`;
    return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
  };

  /* ---------------------------------------------------------------- */

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <h3 className="text-2xl font-black">Marketing e anúncios</h3>
        <p className="mt-1 max-w-3xl text-sm text-sand">
          Meça de onde vêm os pedidos, descubra em que etapa o cliente desiste e
          recupere quem montou o carrinho e não finalizou. Nesta demonstração,
          os dados ficam só no seu navegador — nada é enviado sem você ligar
          uma conta de verdade.
        </p>
        {dirty && (
          <p className="mt-2 text-sm font-bold text-brasa2">
            Você tem alterações não salvas nos cartões de medição abaixo.
          </p>
        )}
      </div>

      {/* ---------- Pixel + Google ---------- */}
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <section className={`${cardCls} min-w-0`} aria-label="Meta Pixel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-lg font-extrabold">
                Meta Pixel (anúncios no Facebook e Instagram)
              </h4>
              <p className="mt-1 text-sm text-sand">
                É o que mostra para a Meta quem visitou o cardápio, montou o
                carrinho e comprou — para o anúncio buscar mais gente parecida
                com quem compra.
              </p>
            </div>
            <StatusPill kind={pixelStatus} text={STATUS_TEXT[pixelStatus]} />
          </div>

          <div className="mt-4 space-y-4">
            <Field label="Pixel ID (só números)">
              <input
                className={inputCls}
                inputMode="numeric"
                autoComplete="off"
                placeholder="Ex.: 123456789012345"
                value={form.pixelId}
                onChange={(e) => set("pixelId", e.target.value)}
                aria-invalid={pixelError != null}
              />
            </Field>
            {pixelError && <p className="text-sm font-semibold text-red-400">{pixelError}</p>}

            <div className="flex items-center justify-between gap-3 rounded-xl border border-cream/10 bg-coal px-4 py-3">
              <span className="text-sm font-bold">
                {form.pixelEnabled ? "Medição ligada" : "Medição desligada"}
              </span>
              <Toggle
                checked={form.pixelEnabled}
                onChange={(v) => set("pixelEnabled", v)}
                label="Ligar ou desligar o Meta Pixel"
              />
            </div>

            <p className="text-sm text-sand">
              <strong className="text-cream">Onde pegar o ID:</strong> abra o{" "}
              <strong className="text-cream">Gerenciador de Eventos da Meta</strong>{" "}
              → <strong className="text-cream">Fontes de dados</strong> → selecione
              o seu pixel → o <strong className="text-cream">ID</strong> aparece
              logo abaixo do nome dele. Copie e cole aqui.
            </p>

            <button type="button" className={btnPrimary} onClick={savePixel}>
              Salvar Pixel
            </button>
          </div>

          <div className="mt-5 border-t border-cream/10 pt-4">
            <p className="text-sm font-extrabold">O que o cardápio avisa para a Meta:</p>
            <ul className="mt-2 space-y-1.5 text-sm text-sand">
              {PIXEL_EVENTS.map((event) => (
                <li key={event.name} className="flex flex-wrap items-baseline gap-x-2">
                  <code className="rounded bg-coal px-1.5 py-0.5 text-xs font-bold text-brasa2">
                    {event.name}
                  </code>
                  <span>quando {event.plain}.</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={`${cardCls} min-w-0`} aria-label="Google Tag Manager e GA4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-lg font-extrabold">Google Tag Manager e GA4</h4>
              <p className="mt-1 text-sm text-sand">
                Para quem anuncia no Google ou quer acompanhar as visitas no
                Google Analytics. Pode usar um, o outro ou os dois.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold">Tag Manager</p>
                <StatusPill kind={gtmStatus} text={STATUS_TEXT[gtmStatus]} />
              </div>
              <Field label="ID do Tag Manager (GTM-XXXX)">
                <input
                  className={inputCls}
                  autoComplete="off"
                  placeholder="Ex.: GTM-ABC1234"
                  value={form.gtmId}
                  onChange={(e) => set("gtmId", e.target.value)}
                  aria-invalid={gtmError != null}
                />
              </Field>
              {gtmError && <p className="text-sm font-semibold text-red-400">{gtmError}</p>}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-cream/10 bg-coal px-4 py-3">
                <span className="text-sm font-bold">
                  {form.gtmEnabled ? "Tag Manager ligado" : "Tag Manager desligado"}
                </span>
                <Toggle
                  checked={form.gtmEnabled}
                  onChange={(v) => set("gtmEnabled", v)}
                  label="Ligar ou desligar o Google Tag Manager"
                />
              </div>
            </div>

            <div className="space-y-3 border-t border-cream/10 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold">Google Analytics (GA4)</p>
                <StatusPill kind={ga4Status} text={STATUS_TEXT[ga4Status]} />
              </div>
              <Field label="ID do GA4 (G-XXXX)">
                <input
                  className={inputCls}
                  autoComplete="off"
                  placeholder="Ex.: G-ABC123XYZ"
                  value={form.ga4Id}
                  onChange={(e) => set("ga4Id", e.target.value)}
                  aria-invalid={ga4Error != null}
                />
              </Field>
              {ga4Error && <p className="text-sm font-semibold text-red-400">{ga4Error}</p>}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-cream/10 bg-coal px-4 py-3">
                <span className="text-sm font-bold">
                  {form.ga4Enabled ? "GA4 ligado" : "GA4 desligado"}
                </span>
                <Toggle
                  checked={form.ga4Enabled}
                  onChange={(v) => set("ga4Enabled", v)}
                  label="Ligar ou desligar o Google Analytics GA4"
                />
              </div>
            </div>

            <button type="button" className={btnPrimary} onClick={saveGoogle}>
              Salvar Google
            </button>
          </div>
        </section>
      </div>

      {/* ---------- Nota honesta: API de Conversões ---------- */}
      <section className="rounded-2xl border border-brasa/30 bg-brasa/5 p-5" aria-label="API de Conversões">
        <h4 className="font-extrabold">E a API de Conversões (medição pelo servidor)?</h4>
        <p className="mt-1 text-sm text-sand">
          Ela é um passo de produção: exige um token secreto guardado no
          servidor da loja, nunca no navegador do cliente. Por segurança, esta
          demonstração não coleta nem guarda token nenhum. O Pixel no navegador,
          ligado acima, já mede o funil inteiro — visitas, carrinho, checkout e
          compra. Quando a loja for para o ar de verdade, a API de Conversões
          entra como reforço dessa medição.
        </p>
      </section>

      {/* ---------- Funil ---------- */}
      <section className={`${cardCls} min-w-0`} aria-label="Funil de conversão">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-lg font-extrabold">Funil de conversão</h4>
            <p className="mt-1 max-w-2xl text-sm text-sand">
              Quantas pessoas avançam em cada etapa, da visita até a compra. É
              aqui que você descobre onde o cliente desiste.
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-brasa/40 bg-brasa/10 px-3 py-1 text-xs font-extrabold text-brasa2">
            inclui base de exemplo da demonstração
          </span>
        </div>

        <div className="mt-5 space-y-4">
          {funnel.map((step, index) => {
            const prev = index > 0 ? funnel[index - 1] : null;
            return (
              <div key={step.event} className="min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 font-bold">
                    {step.label}{" "}
                    <code className="rounded bg-coal px-1.5 py-0.5 text-xs font-bold text-brasa2">
                      {step.event}
                    </code>
                  </p>
                  <p className="text-sm text-sand">
                    <strong className="text-base text-cream">
                      {step.total.toLocaleString("pt-BR")}
                    </strong>{" "}
                    · {step.demo.toLocaleString("pt-BR")} de exemplo +{" "}
                    {step.real.toLocaleString("pt-BR")} desta sessão
                    {prev && (
                      <>
                        {" "}· <strong className="text-brasa2">{percent(step.total, prev.total)}</strong>{" "}
                        da etapa anterior
                      </>
                    )}
                  </p>
                </div>
                <div className="mt-1.5 h-4 overflow-hidden rounded-full bg-coal">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brasa to-brasa2 transition-all"
                    style={{ width: `${Math.max(2, (step.total / funnelMax) * 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-sm text-sand">
          Conversão geral (visita → compra):{" "}
          <strong className="text-cream">
            {percent(funnel[3].total, funnel[0].total)}
          </strong>
          . Os números de exemplo são só uma base da demonstração para você ver
          o formato do relatório — não são resultado de uma loja real. Conforme
          você navega no cardápio e faz pedidos de teste, os eventos desta
          sessão somam por cima.
        </p>
      </section>

      {/* ---------- Eventos disparados ---------- */}
      <section className={`${cardCls} min-w-0`} aria-label="Eventos disparados">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-lg font-extrabold">Eventos disparados</h4>
            <p className="mt-1 max-w-2xl text-sm text-sand">
              O registro do que o cardápio avisou para as plataformas de anúncio.
              Serve para testar a medição aqui mesmo, sem precisar abrir o
              Gerenciador de Eventos da Meta: navegue no cardápio, monte um
              carrinho e veja os eventos aparecerem.
            </p>
          </div>
          <button
            type="button"
            className={btnGhost}
            disabled={state.events.length === 0}
            onClick={() => {
              update((draft) => {
                draft.events = [];
                return draft;
              });
              toast("Registro de eventos limpo.");
            }}
          >
            Limpar registro
          </button>
        </div>

        {recentEvents.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="Nenhum evento registrado ainda"
              hint="Abra o cardápio, veja um produto ou monte um carrinho — os eventos aparecem aqui na hora."
            />
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-cream/10">
            {recentEvents.map((event) => (
              <li
                key={event.id}
                className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5"
              >
                <span className="shrink-0 text-sm font-semibold text-sand">
                  {formatWhen(event.createdAt)}
                </span>
                <span className="min-w-0 whitespace-nowrap font-bold">
                  {EVENT_LABEL[event.name] ?? event.name}{" "}
                  <code className="rounded bg-coal px-1.5 py-0.5 text-xs font-bold text-brasa2">
                    {event.name}
                  </code>
                </span>
                {event.demo && <DemoBadge />}
                {event.detail && (
                  <span className="min-w-0 break-words text-sm text-sand">{event.detail}</span>
                )}
                {event.value != null && (
                  <span className="ml-auto shrink-0 font-extrabold text-brasa2">
                    {money(event.value)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {state.events.length > recentEvents.length && (
          <p className="mt-3 text-sm text-sand">
            Mostrando os {recentEvents.length} eventos mais recentes de{" "}
            {state.events.length.toLocaleString("pt-BR")} registrados.
          </p>
        )}
      </section>

      {/* ---------- Link de campanha + QR de mesa ---------- */}
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <section className={`${cardCls} min-w-0`} aria-label="Gerador de link de campanha">
          <h4 className="text-lg font-extrabold">Gerador de link de campanha</h4>
          <p className="mt-1 text-sm text-sand">
            Monte o link do anúncio já marcado com a origem. Cole esse link no
            anúncio (ou na bio, nos stories, no disparo de WhatsApp) e cada
            pedido que vier dele chega no painel marcado com de onde veio.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Fonte (de onde vem o clique)">
              <select
                className={inputCls}
                value={sourcePreset}
                onChange={(e) => setSourcePreset(e.target.value)}
              >
                <option value="meta">Meta (Facebook/Instagram Ads)</option>
                <option value="instagram">Instagram (orgânico)</option>
                <option value="google">Google</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="outra">Outra fonte…</option>
              </select>
            </Field>
            <Field label="Meio">
              <select
                className={inputCls}
                value={medium}
                onChange={(e) => setMedium(e.target.value)}
              >
                <option value="cpc">cpc — anúncio pago</option>
                <option value="social">social — post orgânico</option>
                <option value="stories">stories</option>
              </select>
            </Field>
            {sourcePreset === "outra" && (
              <Field label="Nome da fonte">
                <input
                  className={inputCls}
                  autoComplete="off"
                  placeholder="Ex.: panfleto, radio, tiktok"
                  value={sourceCustom}
                  onChange={(e) => setSourceCustom(e.target.value)}
                />
              </Field>
            )}
            <Field label="Campanha">
              <input
                className={inputCls}
                autoComplete="off"
                placeholder="Ex.: promo fim de semana"
                value={campaign}
                onChange={(e) => setCampaign(e.target.value)}
              />
            </Field>
          </div>

          <div className="mt-4">
            <Field label="Link pronto para colar no anúncio">
              <input
                ref={campaignInputRef}
                className={`${inputCls} break-all text-sm`}
                readOnly
                value={campaignLink}
                onFocus={(e) => e.target.select()}
              />
            </Field>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={btnPrimary}
              onClick={() => void copyText(campaignLink, campaignInputRef.current)}
            >
              Copiar link
            </button>
            <p className="min-w-0 text-sm text-sand">
              Pedidos desse link chegam marcados como{" "}
              <strong className="text-cream">{originLabel(source || undefined)}</strong>
              {campaignSlug && (
                <>
                  {" "}· campanha <strong className="text-cream">{campaignSlug}</strong>
                </>
              )}
              .
            </p>
          </div>
        </section>

        <section className={`${cardCls} min-w-0`} aria-label="QR Code de mesa">
          <h4 className="text-lg font-extrabold">QR Code de mesa</h4>
          <p className="mt-1 text-sm text-sand">
            No modo mesa, o cliente escaneia o QR, pede pelo celular sem taxa de
            entrega e o pedido cai no painel marcado com o número da mesa —
            ninguém precisa esperar o garçom anotar.
          </p>

          <div className="mt-4 flex flex-wrap items-start gap-5">
            <div className="min-w-0 flex-1 basis-56 space-y-4">
              <Field label="Número da mesa">
                <input
                  className={inputCls}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="Ex.: 7"
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value.replace(/[^\d]/g, ""))}
                  aria-invalid={!tableValid}
                />
              </Field>
              {!tableValid && (
                <p className="text-sm font-semibold text-red-400">
                  Informe um número de mesa válido (só números, maior que zero).
                </p>
              )}
              <Field label="Link da mesa">
                <input
                  ref={qrInputRef}
                  className={`${inputCls} break-all text-sm`}
                  readOnly
                  value={tableLink}
                  placeholder="Informe a mesa para gerar o link"
                  onFocus={(e) => e.target.select()}
                />
              </Field>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={!tableValid}
                  onClick={() => void copyText(tableLink, qrInputRef.current)}
                >
                  Copiar link
                </button>
                <button
                  type="button"
                  className={btnGhost}
                  disabled={!tableValid}
                  onClick={printQr}
                >
                  Imprimir QR
                </button>
              </div>
            </div>

            <div className="mx-auto shrink-0 text-center">
              {tableValid && !qrError ? (
                // QR gerado por serviço externo; se falhar, o link escrito ao lado continua valendo.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrSrc}
                  alt={`QR Code da mesa ${Number(tableNumber)}`}
                  width={220}
                  height={220}
                  className="h-44 w-44 rounded-2xl bg-white p-2 sm:h-[220px] sm:w-[220px]"
                  onError={() => setQrError(true)}
                />
              ) : (
                <div className="grid h-44 w-44 place-items-center rounded-2xl border border-dashed border-cream/20 bg-coal px-4 text-center text-sm text-sand sm:h-[220px] sm:w-[220px]">
                  {tableValid
                    ? "Não consegui gerar a imagem do QR agora. Use o link escrito ao lado — ele abre o mesmo cardápio da mesa."
                    : "O QR aparece aqui quando você informar a mesa."}
                </div>
              )}
              {tableValid && (
                <p className="mt-2 text-sm font-extrabold">Mesa {Number(tableNumber)}</p>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ---------- Origem dos pedidos + carrinhos abandonados ---------- */}
      <div className="grid min-w-0 gap-5 lg:grid-cols-5">
        <section className={`${cardCls} min-w-0 lg:col-span-2`} aria-label="Origem dos pedidos">
          <h4 className="text-lg font-extrabold">Origem dos pedidos</h4>
          <p className="mt-1 text-sm text-sand">
            De onde vieram os pedidos válidos (cancelados não contam) e quanto
            cada canal faturou. É o número que diz se o anúncio está se pagando.
          </p>

          {originRows.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Nenhum pedido válido ainda"
                hint="Quando os pedidos chegarem, a origem de cada um aparece aqui."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-4">
              {originRows.map((row) => (
                <li key={row.label} className="min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="min-w-0 break-words font-bold">{row.label}</p>
                    <p className="text-sm text-sand">
                      {row.orders.toLocaleString("pt-BR")}{" "}
                      {row.orders === 1 ? "pedido" : "pedidos"} ·{" "}
                      <strong className="text-cream">{money(row.revenue)}</strong>
                    </p>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-coal">
                    <div
                      className="h-full rounded-full bg-brasa transition-all"
                      style={{ width: `${Math.max(2, (row.revenue / originMaxRevenue) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${cardCls} min-w-0 lg:col-span-3`} aria-label="Carrinhos abandonados">
          <h4 className="text-lg font-extrabold">Carrinhos abandonados</h4>
          <p className="mt-1 text-sm text-sand">
            Quem montou o pedido, informou o telefone e não finalizou. Uma
            mensagem rápida no WhatsApp costuma recuperar boa parte dessas
            vendas.
          </p>

          {state.abandonedCarts.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Nenhum carrinho abandonado"
                hint="Quando alguém montar um pedido e não finalizar, ele aparece aqui para você recuperar."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {state.abandonedCarts.map((cart) => (
                <li
                  key={cart.id}
                  className="min-w-0 rounded-2xl border border-cream/10 bg-coal p-4"
                >
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="min-w-0 break-words font-extrabold">{cart.name}</p>
                    {cart.demo && <DemoBadge />}
                    <span className="ml-auto shrink-0 font-extrabold text-brasa2">
                      {money(cart.total)}
                    </span>
                  </div>
                  <p className="mt-1 break-words text-sm text-sand">{cart.summary}</p>
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-sand">
                    <span>{cart.phone}</span>
                    {cart.originLabel && <span>Veio de: {cart.originLabel}</span>}
                    <span>Montado em {formatWhen(cart.updatedAt)}</span>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <a
                      className={btnPrimary}
                      href={whatsappLink(cart.name, cart.phone, cart.summary, cart.total)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Recuperar no WhatsApp
                    </a>
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => removeAbandoned(cart.id)}
                    >
                      Remover da lista
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
