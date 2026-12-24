"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { buildSeed } from "./seed";
import { fetchSupabaseCatalog, fetchSupabaseStoreData } from "./supabase";
import { fireExternalEvent, type TrackParams } from "./tracking";
import type { AppState, Order, OrderStatus } from "./types";
import { uid } from "./types";

const STORAGE_KEY = "brasa-burger-demo-v1";

interface StoreContextValue {
  state: AppState;
  ready: boolean;
  /** Atualiza o estado de forma imutável e persiste no localStorage. */
  update: (fn: (draft: AppState) => AppState) => void;
  placeOrder: (order: Omit<Order, "id" | "code" | "createdAt" | "status">) => Order;
  setOrderStatus: (orderId: string, status: OrderStatus) => void;
  adjustStock: (
    productId: string,
    type: "entrada" | "saida" | "ajuste",
    qty: number,
    reason: string,
  ) => void;
  /** Registra o evento no painel local e dispara nas plataformas ligadas (Pixel/GTM/GA4). */
  track: (name: string, params?: TrackParams) => void;
  resetDemo: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadInitial(): AppState {
  if (typeof window === "undefined") return buildSeed();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.products) && parsed.settings) {
        return migrate(parsed);
      }
    }
  } catch {
    // localStorage indisponível/corrompido: volta para o seed.
  }
  return buildSeed();
}

/** Traz estados salvos de versões anteriores para o formato v4 sem apagar a demo do visitante. */
function migrate(parsed: AppState): AppState {
  const seed = buildSeed();
  const state: AppState = { ...seed, ...parsed, version: 4 };
  state.settings = {
    ...seed.settings,
    ...parsed.settings,
    marketing: { ...seed.settings.marketing, ...(parsed.settings.marketing ?? {}) },
    loyalty: { ...seed.settings.loyalty, ...(parsed.settings.loyalty ?? {}) },
    offer: { ...seed.settings.offer, ...(parsed.settings.offer ?? {}) },
  };
  state.drivers = parsed.drivers ?? seed.drivers;
  state.loyalty = parsed.loyalty ?? seed.loyalty;
  state.events = parsed.events ?? seed.events;
  state.abandonedCarts = parsed.abandonedCarts ?? seed.abandonedCarts;
  state.cashSessions = parsed.cashSessions ?? seed.cashSessions;
  state.funnelSeed = parsed.funnelSeed ?? seed.funnelSeed;
  state.accounts = parsed.accounts ?? seed.accounts;
  state.sessionCustomerId = parsed.sessionCustomerId ?? null;
  if (state.sessionCustomerId && !state.accounts.some((a) => a.id === state.sessionCustomerId))
    state.sessionCustomerId = null;
  // v4: detector de conta completa. Contas demo já nascem completas e
  // confirmadas; contas reais antigas ganham os campos novos sem apagar
  // nada — quem estiver incompleto cai na tela de cadastro ao abrir.
  for (const account of state.accounts) {
    account.addresses = account.addresses ?? [];
    account.favoriteProductIds = account.favoriteProductIds ?? [];
    if (account.demo) {
      const seedAccount = seed.accounts.find((a) => a.id === account.id);
      account.emailVerified = account.emailVerified ?? true;
      account.emailVerifiedVia = account.emailVerifiedVia ?? "demo";
      account.phoneVerified = account.phoneVerified ?? true;
      account.termsAcceptedAt =
        account.termsAcceptedAt ?? seedAccount?.termsAcceptedAt ?? account.createdAt;
      account.registrationCompletedAt =
        account.registrationCompletedAt ?? account.termsAcceptedAt;
      for (const address of account.addresses) {
        const seedAddress = seedAccount?.addresses.find((a) => a.id === address.id);
        address.cep = address.cep ?? seedAddress?.cep;
        address.city = address.city ?? seedAddress?.city;
        address.uf = address.uf ?? seedAddress?.uf;
      }
    }
  }
  for (const product of state.products) {
    const seedProduct = seed.products.find((x) => x.id === product.id);
    if (product.cost == null) product.cost = seedProduct?.cost ?? Math.round(product.price * 45) / 100;
    if (!product.badges) product.badges = seedProduct?.badges ?? [];
    if (product.offerOfDay == null) product.offerOfDay = seedProduct?.offerOfDay ?? false;
    if (product.kcal == null) product.kcal = seedProduct?.kcal;
    if (product.prepMinutes == null) product.prepMinutes = seedProduct?.prepMinutes;
  }
  for (const order of state.orders) {
    if (!order.channel) order.channel = order.mode === "mesa" ? "mesa" : "cardapio";
    if (!order.origin) order.origin = { label: "Direto" };
    for (const item of order.items) {
      if (item.cost == null)
        item.cost = state.products.find((x) => x.id === item.productId)?.cost ?? 0;
    }
  }
  return state;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => buildSeed());
  const [ready, setReady] = useState(false);
  const hydrated = useRef(false);

  // Hidrata do localStorage só no cliente (evita divergência SSR/CSR).
  useEffect(() => {
    setState(loadInitial());
    hydrated.current = true;
    setReady(true);
  }, []);

  // Cardápio real do Supabase existente (somente leitura nesta fase):
  // categorias/produtos/adicionais gerados substituem os do seed local.
  // Sem rede ou banco vazio, fetchSupabaseCatalog devolve null e a loja
  // segue com o seed, sem quebrar. Edições do admin continuam locais e
  // são sobrescritas na próxima abertura — escrita no banco exige
  // supabase/adaptacao.sql + login admin (ver README).
  const catalogFetched = useRef(false);
  useEffect(() => {
    if (catalogFetched.current) return;
    catalogFetched.current = true;
    let cancelled = false;
    fetchSupabaseCatalog().then((catalog) => {
      if (cancelled || !catalog) return;
      setState((prev) => ({
        ...prev,
        categories: catalog.categories,
        products: catalog.products,
        extras: catalog.extras,
      }));
    });
    // Cupons/zonas/configurações do banco quando existirem (fallback seed).
    fetchSupabaseStoreData().then((data) => {
      if (cancelled) return;
      setState((prev) => ({
        ...prev,
        coupons: data.coupons ?? prev.coupons,
        zones: data.zones ?? prev.zones,
        settings: data.settings
          ? {
              ...prev.settings,
              ...data.settings,
              marketing: { ...prev.settings.marketing, ...(data.settings.marketing ?? {}) },
              loyalty: { ...prev.settings.loyalty, ...(data.settings.loyalty ?? {}) },
              offer: { ...prev.settings.offer, ...(data.settings.offer ?? {}) },
            }
          : prev.settings,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Sem espaço/permissão: a demo continua em memória.
    }
  }, [state]);

  const update = useCallback((fn: (draft: AppState) => AppState) => {
    setState((prev) => fn(structuredClone(prev)));
  }, []);

  const placeOrder = useCallback<StoreContextValue["placeOrder"]>(
    (input) => {
      const code =
        "BB-" +
        Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, "X");
      const order: Order = {
        ...input,
        id: uid(),
        code,
        createdAt: new Date().toISOString(),
        status: "novo",
        channel: input.channel ?? "cardapio",
        origin: input.origin ?? { label: "Direto" },
      };
      update((draft) => {
        // Baixa de estoque + histórico
        for (const item of order.items) {
          const product = draft.products.find((p) => p.id === item.productId);
          if (product) {
            product.stock = Math.max(0, product.stock - item.qty);
            draft.movements.unshift({
              id: uid(),
              productId: product.id,
              productName: product.name,
              type: "pedido",
              qty: -item.qty,
              reason: `Pedido ${order.code}`,
              createdAt: order.createdAt,
            });
          }
        }
        // Aceite automático: pedido já entra em preparo
        if (draft.settings.autoAccept && order.channel !== "ifood") {
          order.status = "preparando";
          order.acceptedAt = order.createdAt;
        }
        // Fidelidade: debita o saldo usado; o ganho entra na entrega
        const loyaltyCfg = draft.settings.loyalty;
        const itemsValue = Math.max(0, order.subtotal - order.discount);
        if (loyaltyCfg.enabled) {
          order.cashbackEarned =
            loyaltyCfg.mode === "cashback"
              ? Math.round(itemsValue * loyaltyCfg.cashbackPercent) / 100
              : 0;
          order.pointsEarned =
            loyaltyCfg.mode === "pontos"
              ? Math.floor(itemsValue * loyaltyCfg.pointsPerReal)
              : 0;
        }
        if ((order.cashbackUsed ?? 0) > 0) {
          const phone = order.phone.replace(/\D/g, "");
          const account = draft.loyalty.find((a) => a.phone === phone);
          if (account) {
            account.balance = Math.max(0, Math.round((account.balance - order.cashbackUsed!) * 100) / 100);
            account.updatedAt = order.createdAt;
          }
        }
        // Pedido concluído limpa o carrinho abandonado desse telefone
        draft.abandonedCarts = draft.abandonedCarts.filter(
          (c) => c.phone.replace(/\D/g, "") !== order.phone.replace(/\D/g, ""),
        );
        if (order.couponCode) {
          const coupon = draft.coupons.find(
            (c) => c.code.toUpperCase() === order.couponCode!.toUpperCase(),
          );
          if (coupon) coupon.usedCount += 1;
        }
        // Pedido de cliente logado: mantém telefone/nome da conta em dia
        if (order.customerId) {
          const account = draft.accounts.find((a) => a.id === order.customerId);
          if (account) {
            if (!account.phone) account.phone = order.phone.replace(/\D/g, "");
            if (order.customerName.trim()) account.name = order.customerName.trim();
          }
        }
        draft.orders.unshift(order);
        return draft;
      });
      return order;
    },
    [update],
  );

  const setOrderStatus = useCallback(
    (orderId: string, status: OrderStatus) => {
      update((draft) => {
        const order = draft.orders.find((o) => o.id === orderId);
        if (!order || order.status === status) return draft;
        const wasCancelled = order.status === "cancelado";
        order.status = status;
        if ((status === "confirmado" || status === "preparando") && !order.acceptedAt) {
          order.acceptedAt = new Date().toISOString();
        }
        // Fidelidade: credita ao entregar; cancelar devolve o saldo usado
        const phone = order.phone.replace(/\D/g, "");
        let account = draft.loyalty.find((a) => a.phone === phone);
        if (status === "entregue" && !order.cashbackCredited && draft.settings.loyalty.enabled) {
          if (!account) {
            account = { phone, name: order.customerName, balance: 0, points: 0, updatedAt: new Date().toISOString() };
            draft.loyalty.push(account);
          }
          account.balance = Math.round((account.balance + (order.cashbackEarned ?? 0)) * 100) / 100;
          account.points += order.pointsEarned ?? 0;
          account.name = order.customerName;
          account.updatedAt = new Date().toISOString();
          order.cashbackCredited = true;
        }
        if (status === "cancelado" && !wasCancelled && (order.cashbackUsed ?? 0) > 0) {
          if (!account) {
            account = { phone, name: order.customerName, balance: 0, points: 0, updatedAt: new Date().toISOString() };
            draft.loyalty.push(account);
          }
          account.balance = Math.round((account.balance + order.cashbackUsed!) * 100) / 100;
          account.updatedAt = new Date().toISOString();
        }
        // Cancelar devolve o estoque; descancelar volta a baixar.
        if (status === "cancelado" && !wasCancelled) {
          for (const item of order.items) {
            const product = draft.products.find((p) => p.id === item.productId);
            if (product) {
              product.stock += item.qty;
              draft.movements.unshift({
                id: uid(),
                productId: product.id,
                productName: product.name,
                type: "cancelamento",
                qty: item.qty,
                reason: `Cancelamento do pedido ${order.code}`,
                createdAt: new Date().toISOString(),
              });
            }
          }
        }
        return draft;
      });
    },
    [update],
  );

  const adjustStock = useCallback<StoreContextValue["adjustStock"]>(
    (productId, type, qty, reason) => {
      update((draft) => {
        const product = draft.products.find((p) => p.id === productId);
        if (!product) return draft;
        let delta = 0;
        if (type === "entrada") delta = Math.abs(qty);
        if (type === "saida") delta = -Math.abs(qty);
        if (type === "ajuste") delta = qty - product.stock; // qty = novo saldo
        product.stock = Math.max(0, product.stock + delta);
        draft.movements.unshift({
          id: uid(),
          productId: product.id,
          productName: product.name,
          type,
          qty: delta,
          reason:
            reason ||
            (type === "ajuste" ? `Ajuste para ${product.stock} un.` : "Movimentação manual"),
          createdAt: new Date().toISOString(),
        });
        return draft;
      });
    },
    [update],
  );

  const stateRef = useRef(state);
  stateRef.current = state;

  const track = useCallback((name: string, params: TrackParams = {}) => {
    fireExternalEvent(stateRef.current.settings.marketing, name, params);
    update((draft) => {
      draft.events.unshift({
        id: uid(),
        name,
        value: params.value,
        detail: params.detail ?? params.content_name,
        createdAt: new Date().toISOString(),
      });
      draft.events = draft.events.slice(0, 200);
      return draft;
    });
  }, [update]);

  const resetDemo = useCallback(() => {
    const seed = buildSeed();
    setState(seed);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(
    () => ({ state, ready, update, placeOrder, setOrderStatus, adjustStock, track, resetDemo }),
    [state, ready, update, placeOrder, setOrderStatus, adjustStock, track, resetDemo],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore precisa estar dentro de StoreProvider");
  return ctx;
}
