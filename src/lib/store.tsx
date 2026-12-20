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
  resetDemo: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadInitial(): AppState {
  if (typeof window === "undefined") return buildSeed();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.products)) {
        return parsed;
      }
    }
  } catch {
    // localStorage indisponível/corrompido: volta para o seed.
  }
  return buildSeed();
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
        if (order.couponCode) {
          const coupon = draft.coupons.find(
            (c) => c.code.toUpperCase() === order.couponCode!.toUpperCase(),
          );
          if (coupon) coupon.usedCount += 1;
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
    () => ({ state, ready, update, placeOrder, setOrderStatus, adjustStock, resetDemo }),
    [state, ready, update, placeOrder, setOrderStatus, adjustStock, resetDemo],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore precisa estar dentro de StoreProvider");
  return ctx;
}
