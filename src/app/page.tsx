"use client";

import { useEffect, useState } from "react";
import Storefront from "@/components/Storefront";
import Admin from "@/components/Admin";
import { Toast, useToast } from "@/components/ui";
import { useStore } from "@/lib/store";
import { isStoreOpen } from "@/lib/types";
import { ensureTrackingScripts } from "@/lib/tracking";

type View = "loja" | "admin";

export default function Page() {
  const [view, setView] = useState<View>("loja");
  const [toastMessage, toast] = useToast();
  const { state, ready } = useStore();
  const open = isStoreOpen(state.settings);

  // Pixel/GTM/GA4: injeta os scripts oficiais assim que um ID válido é salvo e ligado
  useEffect(() => {
    if (ready) ensureTrackingScripts(state.settings.marketing);
  }, [ready, state.settings.marketing]);

  const goAdmin = () => {
    setView("admin");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const goStore = () => {
    setView("loja");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-50 border-b border-cream/10 bg-coal/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <button onClick={goStore} className="text-left leading-none" aria-label="Brasa Burger — voltar à loja">
            <span className="text-xl font-black tracking-tight">
              BRASA<span className="text-brasa">BURGER</span>
            </span>
            <span className="mt-0.5 block text-[10px] font-bold tracking-[0.28em] text-sand">
              HAMBURGUERIA ARTESANAL
            </span>
          </button>

          <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Navegação principal">
            <span
              className={`mr-1 hidden rounded-full px-3 py-1.5 text-xs font-extrabold sm:inline-block ${
                open ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"
              }`}
            >
              {open ? "● Aberto" : "● Fechado"}
            </span>
            <button
              onClick={goStore}
              className={`whitespace-nowrap rounded-full px-3 py-2 text-sm font-bold transition sm:px-4 sm:text-base ${
                view === "loja" ? "bg-brasa text-[#1c1005]" : "text-sand hover:text-cream"
              }`}
            >
              Loja
            </button>
            <button
              onClick={goAdmin}
              className={`whitespace-nowrap rounded-full px-3 py-2 text-sm font-bold transition sm:px-4 sm:text-base ${
                view === "admin" ? "bg-brasa text-[#1c1005]" : "text-sand hover:text-cream"
              }`}
            >
              Área do lojista
            </button>
          </nav>
        </div>
      </header>

      <main>
        {!ready ? (
          <div className="mx-auto max-w-6xl px-4 py-24 text-center text-sand sm:px-6">
            <p className="text-lg font-bold">Acendendo a brasa…</p>
            <p className="mt-1 text-sm">Carregando cardápio e estoque da demonstração.</p>
          </div>
        ) : view === "loja" ? (
          <Storefront onGoAdmin={goAdmin} toast={toast} />
        ) : (
          <Admin toast={toast} />
        )}
      </main>

      <footer className="border-t border-cream/10">
        <div className="mx-auto max-w-7xl space-y-3 px-4 py-8 pb-36 text-sm text-sand sm:px-6 md:pb-8">
          <p>
            <strong className="text-cream">{state.settings.storeName}</strong> ·
            Hamburgueria artesanal · {state.settings.address}
          </p>
          <p>
            Pedidos pelo cardápio online, acompanhamento por código e área do
            lojista com pedidos, estoque, cupons e relatórios.
          </p>
          <p className="rounded-xl border border-dashed border-brasa2/40 px-4 py-3 text-brasa2">
            Projeto demonstrativo — empresa fictícia, criado por Gabriel Suenaga
            para portfólio. Nenhum pedido real é processado; os dados ficam
            salvos apenas no seu navegador e podem ser restaurados no painel.
          </p>
        </div>
      </footer>

      <Toast message={toastMessage} />
    </div>
  );
}
