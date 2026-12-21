"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import {
  currentAccount,
  defaultAddress,
  isAccountComplete,
  toggleFavorite,
  upsertAccountAndLogin,
} from "@/lib/account";
import { captureOrigin } from "@/lib/tracking";
import type { Order, OrderOrigin, Product } from "@/lib/types";
import { isStoreOpen, money, productPrice, todayHoursLabel, uid } from "@/lib/types";
import { EmptyState, Modal, btnGhost, btnPrimary } from "./ui";
import ProductCard from "./store/ProductCard";
import ProductDetail from "./store/ProductDetail";
import CartDrawer from "./store/CartDrawer";
import OrdersView from "./store/OrdersView";
import AccountView from "./store/AccountView";
import LoginModal, { GoogleLoginButton } from "./store/LoginModal";
import RegistrationSheet from "./store/RegistrationSheet";
import {
  Avatar,
  CategoryIcon,
  IconCart,
  IconClock,
  IconHeart,
  IconHome,
  IconMenu,
  IconPin,
  IconReceipt,
  IconSearch,
  IconUser,
  IconWallet,
  type CartLine,
  type StoreView,
} from "./store/shared";

const NAV: { id: StoreView; label: string; Icon: typeof IconHome }[] = [
  { id: "inicio", label: "Início", Icon: IconHome },
  { id: "cardapio", label: "Cardápio", Icon: IconMenu },
  { id: "pedidos", label: "Pedidos", Icon: IconReceipt },
  { id: "conta", label: "Conta", Icon: IconUser },
];

export default function Storefront({
  onGoAdmin,
  toast,
}: {
  onGoAdmin: () => void;
  toast: (msg: string) => void;
}) {
  const { state, update, placeOrder, track } = useStore();
  const { settings } = state;
  const open = isStoreOpen(settings);
  const account = currentAccount(state);

  const [view, setView] = useState<StoreView>("inicio");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("todas");
  const [homeCategory, setHomeCategory] = useState("todas");
  const [detail, setDetail] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginCreating, setLoginCreating] = useState(false);
  const openLogin = (creating = false) => {
    setLoginCreating(creating);
    setLoginOpen(true);
  };
  // Detector de conta: cadastro incompleto abre a tela de cadastro.
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [registrationFromCheckout, setRegistrationFromCheckout] = useState(false);
  const [registrationDismissedFor, setRegistrationDismissedFor] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<Order | null>(null);
  const [restoredCart, setRestoredCart] = useState(false);
  const [mesa, setMesa] = useState<number | null>(null);
  const [origin, setOrigin] = useState<OrderOrigin>({ label: "Direto" });
  const [nowTick, setNowTick] = useState(() => Date.now());
  const pageViewSent = useRef(false);

  // Origem da visita (UTM/fbclid), modo mesa (?mesa=N), carrinho salvo e PageView
  useEffect(() => {
    setOrigin(captureOrigin());
    const params = new URLSearchParams(window.location.search);
    const mesaParam = Number(params.get("mesa"));
    if (mesaParam > 0) setMesa(mesaParam);
    if (params.get("cadastro") === "1" && !account) {
      setLoginCreating(true);
      setLoginOpen(true);
    }
    try {
      const savedCart = window.localStorage.getItem("brasa-burger-cart-v2");
      if (savedCart) {
        const parsed = JSON.parse(savedCart) as CartLine[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCart(parsed);
          setRestoredCart(true);
        }
      }
    } catch { /* ignore */ }
    // Retorno do login Google (redirect): perfil vem em cookie de curta duração
    try {
      const match = document.cookie.match(/(?:^|; )brasa_google_profile=([^;]*)/);
      if (match) {
        document.cookie = "brasa_google_profile=; Max-Age=0; Path=/; SameSite=Lax";
        const profile = JSON.parse(decodeURIComponent(match[1])) as {
          sub: string; name: string; email: string; picture?: string;
          emailVerified?: boolean;
        };
        if (profile?.sub && profile?.email) {
          update((draft) => {
            upsertAccountAndLogin(draft, {
              name: profile.name,
              email: profile.email,
              phone: "",
              photo: profile.picture,
              provider: "google",
              googleSub: profile.sub,
              emailVerified: profile.emailVerified,
            });
            return draft;
          });
          toast(`Bem-vindo(a), ${profile.name.split(" ")[0]}!`);
          setView("conta");
        }
      }
      if (params.get("login") === "erro") {
        toast("Não consegui concluir o login com o Google. Tenta de novo.");
      }
    } catch { /* ignore */ }
    if (!pageViewSent.current) {
      pageViewSent.current = true;
      track("PageView", { detail: mesaParam > 0 ? `Mesa ${mesaParam}` : "Cardápio online" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("brasa-burger-cart-v2", JSON.stringify(cart));
    } catch { /* ignore */ }
  }, [cart]);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  // Detector: logado com cadastro incompleto (novo usuário ou conta antiga
  // incompleta) vê a tela de cadastro ao abrir a loja / ao logar. Conta
  // completa entra direto. "Continuar depois" vale só nesta sessão; no
  // checkout, finalizar logado exige o cadastro (CartDrawer redireciona).
  const accountComplete = isAccountComplete(account);
  useEffect(() => {
    if (!account || accountComplete) return;
    if (registrationDismissedFor === account.id) return;
    if (loginOpen || cartOpen || confirmed || detail) return;
    setRegistrationFromCheckout(false);
    setRegistrationOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, accountComplete, registrationDismissedFor, loginOpen, cartOpen, confirmed, detail]);

  const categories = useMemo(
    () => state.categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
    [state.categories],
  );
  const activeProducts = useMemo(
    () => state.products.filter((p) => p.active),
    [state.products],
  );
  const matchesSearch = (p: Product) => {
    const q = search.trim().toLowerCase();
    return !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
  };
  const menuVisible = activeProducts.filter(
    (p) => (category === "todas" || p.categoryId === category) && matchesSearch(p),
  );
  const homeVisible = activeProducts.filter(
    (p) =>
      (homeCategory === "todas"
        ? p.featured || (p.badges?.includes("mais-vendido") ?? false)
        : p.categoryId === homeCategory) && matchesSearch(p),
  );
  const favorites = account
    ? activeProducts.filter((p) => account.favoriteProductIds.includes(p.id))
    : [];

  const cartQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) map.set(line.productId, (map.get(line.productId) ?? 0) + line.qty);
    return map;
  }, [cart]);

  const lineUnit = (line: CartLine): number => {
    const product = state.products.find((p) => p.id === line.productId);
    if (!product) return 0;
    const extras = line.extraIds.reduce(
      (s, id) => s + (state.extras.find((e) => e.id === id)?.price ?? 0),
      0,
    );
    return productPrice(product) + extras;
  };
  const cartCount = cart.reduce((s, l) => s + l.qty, 0);
  const subtotal = cart.reduce((s, l) => s + lineUnit(l) * l.qty, 0);

  function go(next: StoreView) {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addToCart(line: Omit<CartLine, "key">) {
    const product = state.products.find((p) => p.id === line.productId);
    if (!product) return;
    const already = cartQtyByProduct.get(line.productId) ?? 0;
    if (already + line.qty > product.stock) {
      toast(`Só restam ${product.stock} un. de ${product.name}`);
      return;
    }
    setCart((prev) => [...prev, { ...line, key: uid() }]);
    setRestoredCart(false);
    track("AddToCart", {
      value: Math.round(productPrice(product) * line.qty * 100) / 100,
      content_name: product.name,
      content_ids: [product.id],
      num_items: line.qty,
      detail: `${line.qty}× ${product.name}`,
    });
    toast(`${product.name} adicionado ao pedido`);
  }

  /** Botão + do card: item simples entra direto; personalizável abre o detalhe. */
  function quickAdd(product: Product) {
    if (product.meatPoint || product.extraIds.length > 0) {
      openDetail(product);
      return;
    }
    addToCart({ productId: product.id, qty: 1, extraIds: [] });
  }

  function openDetail(product: Product) {
    setDetail(product);
    track("ViewContent", {
      value: productPrice(product),
      content_name: product.name,
      content_ids: [product.id],
      detail: product.name,
    });
  }

  function openCart() {
    setCartOpen(true);
    setRestoredCart(false);
    track("InitiateCheckout", {
      value: Math.round(subtotal * 100) / 100,
      num_items: cartCount,
      detail: `${cartCount} ${cartCount === 1 ? "item" : "itens"} no carrinho`,
    });
  }

  function handleToggleFavorite(product: Product) {
    if (!account) {
      toast("Entre na sua conta para guardar favoritos");
      setLoginOpen(true);
      return;
    }
    let nowFavorite = false;
    update((draft) => {
      nowFavorite = toggleFavorite(draft, account.id, product.id);
      return draft;
    });
    toast(nowFavorite ? `${product.name} salvo nos favoritos` : `${product.name} removido dos favoritos`);
  }

  function repeatOrder(order: Order) {
    const lines: CartLine[] = [];
    let skipped = 0;
    for (const item of order.items) {
      const product = state.products.find((x) => x.id === item.productId);
      if (!product || !product.active || product.stock <= 0) { skipped += 1; continue; }
      const extraIds = item.extras
        .map((e) => state.extras.find((x) => x.name === e.name)?.id)
        .filter(Boolean) as string[];
      lines.push({
        key: uid(),
        productId: product.id,
        qty: Math.min(item.qty, product.stock),
        extraIds,
        point: item.point,
        obs: item.obs,
      });
    }
    if (lines.length === 0) return toast("Os itens desse pedido estão esgotados agora");
    setCart(lines);
    toast(
      skipped > 0
        ? `Pedido repetido sem ${skipped} item(ns) esgotado(s) — confira e finalize`
        : "Pedido repetido no carrinho — é só finalizar",
    );
    setCartOpen(true);
    track("InitiateCheckout", {
      value: Math.round(lines.reduce((s, l) => s + lineUnit(l) * l.qty, 0) * 100) / 100,
      num_items: lines.reduce((s, l) => s + l.qty, 0),
      detail: `Repetiu o pedido ${order.code}`,
    });
  }

  const offerProducts = activeProducts.filter((p) => p.offerOfDay && p.stock > 0);
  const offerEnds = (() => {
    const [h, m] = settings.offer.endsAtTime.split(":").map(Number);
    const end = new Date();
    end.setHours(h || 23, m || 59, 0, 0);
    return end.getTime();
  })();
  const offerMsLeft = offerEnds - nowTick;
  const offerCountdown =
    offerMsLeft > 0
      ? `${Math.floor(offerMsLeft / 3600000)}h ${String(Math.floor((offerMsLeft % 3600000) / 60000)).padStart(2, "0")}min`
      : null;

  const firstName = account?.name.replace(/ \(demo\)/i, "").split(" ")[0];
  const homeAddress = defaultAddress(account);
  const cardProps = (p: Product) => ({
    product: p,
    favorite: account?.favoriteProductIds.includes(p.id) ?? false,
    onToggleFavorite: () => handleToggleFavorite(p),
    onOpen: () => openDetail(p),
    onQuickAdd: () => quickAdd(p),
  });

  const searchBox = (placeholder: string) => (
    <div className="relative">
      <IconSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sand" />
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={placeholder}
        aria-label="Buscar no cardápio"
        className="w-full rounded-full border border-cream/15 bg-panel py-3.5 pl-12 pr-4 text-cream placeholder:text-sand/60 outline-none focus:border-brasa focus:ring-2 focus:ring-brasa/30"
      />
    </div>
  );

  const categoryChips = (
    active: string,
    onPick: (id: string) => void,
    includeFavorites = false,
  ) => (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Categorias">
      {[{ id: "todas", name: "Todos" }, ...categories].map((c) => (
        <button
          key={c.id}
          role="tab"
          aria-selected={active === c.id}
          onClick={() => onPick(c.id)}
          className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2.5 font-bold transition ${
            active === c.id
              ? "border-brasa bg-brasa text-[#1c1005]"
              : "border-cream/15 bg-panel text-sand hover:border-brasa hover:text-cream"
          }`}
        >
          <CategoryIcon name={c.id === "todas" ? "todos" : c.name} className="h-5 w-5" />
          {c.name}
        </button>
      ))}
      {includeFavorites && favorites.length > 0 && (
        <button
          onClick={() => go("conta")}
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-red-500/40 bg-red-500/10 px-4 py-2.5 font-bold text-red-300 transition hover:border-red-400"
        >
          <IconHeart filled className="h-5 w-5" /> Favoritos
        </button>
      )}
    </div>
  );

  return (
    <div className="pb-28 sm:pb-10">
      {/* Navegação superior (desktop) + carrinho/conta sempre acessíveis */}
      <div className="sticky top-16 z-40 border-b border-cream/10 bg-coal/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5 sm:px-6">
          <nav className="hidden items-center gap-1 md:flex" aria-label="Navegação da loja">
            {NAV.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => go(id)}
                aria-current={view === id ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 font-bold transition ${
                  view === id ? "bg-brasa text-[#1c1005]" : "text-sand hover:text-cream"
                }`}
              >
                <Icon className="h-5 w-5" />
                {id === "conta" && account ? firstName : label}
              </button>
            ))}
          </nav>
          <span className="flex items-center gap-1.5 text-sm font-bold text-sand md:hidden">
            <IconPin className="text-brasa2" />
            {mesa != null ? `Mesa ${mesa}` : "Douradina/PR"}
            <span className={open ? "text-emerald-400" : "text-red-400"}>
              · {open ? "Aberto" : "Fechado"}
            </span>
          </span>
          <div className="ml-auto flex items-center gap-2">
            {account ? (
              <button
                onClick={() => go("conta")}
                className="flex items-center gap-2 rounded-full border border-cream/15 bg-panel py-1 pl-1 pr-3 font-bold transition hover:border-brasa"
                aria-label={`Conta de ${account.name}`}
              >
                <Avatar account={account} size="h-8 w-8 text-xs" />
                <span className="max-w-24 truncate text-sm">{firstName}</span>
              </button>
            ) : (
              <button
                onClick={() => setLoginOpen(true)}
                className="rounded-full border border-cream/20 px-4 py-2 text-sm font-extrabold transition hover:border-brasa hover:text-brasa2"
              >
                Entrar / Cadastrar
              </button>
            )}
            <button
              onClick={openCart}
              aria-label={`Abrir carrinho, ${cartCount} ${cartCount === 1 ? "item" : "itens"}`}
              className="relative grid h-11 w-11 place-items-center rounded-full bg-cream text-coal shadow-lg transition hover:bg-brasa2"
            >
              <IconCart />
              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brasa px-1 text-[11px] font-black text-[#1c1005]">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {view === "inicio" && (
        <main className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-bold text-sand">
                <IconPin className="text-brasa2" />
                {mesa != null
                  ? `Você está na Mesa ${mesa} — sem taxa de entrega`
                  : homeAddress
                    ? `${homeAddress.label} · ${homeAddress.street}, ${homeAddress.number}`
                    : "Douradina/PR e região"}
              </p>
              <h1 className="mt-1.5 text-3xl font-black leading-tight sm:text-4xl">
                {account ? (
                  <>Olá, {firstName}! Burger na brasa <span className="text-brasa">hoje?</span></>
                ) : (
                  <>Burger artesanal, <span className="text-brasa">sem complicação</span>.</>
                )}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-sand">
                <span>
                  <strong className={open ? "text-emerald-400" : "text-red-400"}>
                    {open ? "Aberto agora" : "Fechado agora"}
                  </strong>{" "}
                  · {todayHoursLabel(settings)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <IconClock className="h-4 w-4 text-brasa2" /> Entrega {settings.etaDefault}
                </span>
                <span>Pix, cartão e dinheiro</span>
              </p>
            </div>
          </div>

          <div className="mt-5">{searchBox("Buscar burger, combo, bebida…")}</div>
          <div className="mt-4">{categoryChips(homeCategory, setHomeCategory, true)}</div>

          {restoredCart && cart.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-500/50 bg-amber-500/10 px-5 py-4">
              <p className="font-bold text-amber-200">
                Você deixou itens no carrinho ({cartCount} {cartCount === 1 ? "item" : "itens"} · {money(subtotal)}). Quer continuar de onde parou?
              </p>
              <div className="flex gap-2">
                <button onClick={openCart} className={btnPrimary}>Continuar pedido</button>
                <button
                  onClick={() => { setCart([]); setRestoredCart(false); toast("Carrinho limpo"); }}
                  className={btnGhost}
                >
                  Limpar
                </button>
              </div>
            </div>
          )}

          {account && !accountComplete && (
            <section className="mt-5 rounded-3xl border border-amber-500/50 bg-amber-500/10 p-5" aria-label="Complete seu cadastro">
              <h2 className="text-xl font-black">Falta pouco, {firstName}: complete seu cadastro</h2>
              <p className="mt-1 text-sand">
                Telefone, endereço e confirmação de e-mail ou telefone para
                pedir em 1 toque, sem redigitar nada.
              </p>
              <button
                className={`${btnPrimary} mt-4 w-full sm:w-auto`}
                onClick={() => {
                  setRegistrationFromCheckout(false);
                  setRegistrationDismissedFor(null);
                  setRegistrationOpen(true);
                }}
              >
                Completar cadastro
              </button>
            </section>
          )}

          {!account && (
            <section className="relative mt-5 overflow-hidden rounded-3xl border border-brasa/40 bg-gradient-to-r from-brasa/25 via-panel to-panel p-5 sm:p-6" aria-label="Entrar na conta">
              <div className="relative z-10 max-w-xl">
                <h2 className="text-xl font-black sm:text-2xl">
                  Entre em 1 toque e peça sem redigitar
                </h2>
                <p className="mt-1 text-sand">
                  Nome, telefone, endereços, favoritos e cashback salvos na sua
                  conta
                  {settings.loyalty.enabled && settings.loyalty.mode === "cashback"
                    ? ` — e ${settings.loyalty.cashbackPercent}% de cashback a cada pedido entregue.`
                    : "."}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <GoogleLoginButton onClick={() => openLogin()} className="w-full sm:w-auto" />
                  <button className={`${btnPrimary} w-full sm:w-auto`} onClick={() => openLogin(true)}>
                    Criar conta com e-mail
                  </button>
                </div>
                <p className="mt-2.5 text-xs text-sand">
                  Prefere sem conta? Pode pedir como visitante, sem problema.
                </p>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=900&auto=format&fit=crop"
                alt=""
                aria-hidden
                className="pointer-events-none absolute -right-10 top-1/2 hidden h-56 w-56 -translate-y-1/2 rounded-full object-cover opacity-90 shadow-2xl md:block"
              />
            </section>
          )}

          {settings.offer.enabled && offerProducts.length > 0 && offerCountdown && (
            <section className="mt-5 rounded-3xl border border-brasa/40 bg-gradient-to-r from-brasa/20 via-panel to-panel p-5" aria-label="Oferta do dia">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-black">{settings.offer.title}</h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brasa px-3.5 py-1.5 text-sm font-extrabold text-[#1c1005]">
                  <IconClock className="h-4 w-4" /> Termina em {offerCountdown}
                </span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {offerProducts.slice(0, 2).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => openDetail(p)}
                    className="flex items-center gap-3 rounded-2xl bg-coal/70 p-3 text-left transition hover:border hover:border-brasa"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image} alt={p.name} loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                    <span className="min-w-0">
                      <strong className="block truncate">{p.name}</strong>
                      <span className="text-sm text-sand line-through">{money(p.price)}</span>{" "}
                      <strong className="text-brasa2">{money(productPrice(p))}</strong>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {favorites.length > 0 && !search && (
            <section className="mt-7" aria-label="Seus favoritos">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-extrabold">
                  <IconHeart filled className="text-red-400" /> Seus favoritos
                </h2>
                <button onClick={() => go("conta")} className="text-sm font-extrabold text-brasa2 hover:underline">
                  Ver conta
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {favorites.slice(0, 4).map((p) => (
                  <ProductCard key={p.id} {...cardProps(p)} />
                ))}
              </div>
            </section>
          )}

          <section className="mt-7" aria-label="Destaques">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold">
                {search
                  ? `Resultados para “${search}”`
                  : homeCategory === "todas"
                    ? "Mais pedidos da casa"
                    : categories.find((c) => c.id === homeCategory)?.name}
              </h2>
              <button
                onClick={() => {
                  setCategory(homeCategory);
                  go("cardapio");
                }}
                className="shrink-0 text-sm font-extrabold text-brasa2 hover:underline"
              >
                Ver cardápio completo
              </button>
            </div>
            {homeVisible.length === 0 ? (
              <EmptyState title="Nada encontrado por aqui" hint="Tente outro termo de busca ou categoria." />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {homeVisible.slice(0, 8).map((p) => (
                  <ProductCard key={p.id} {...cardProps(p)} />
                ))}
              </div>
            )}
          </section>

          <section className="mt-8 grid gap-4 md:grid-cols-2" aria-label="Informações da loja">
            <div className="rounded-3xl border border-cream/10 bg-panel p-5">
              <h3 className="font-extrabold">Horários</h3>
              <ul className="mt-2 space-y-1 text-sm text-sand">
                {settings.hours.map((h) => (
                  <li key={h.day} className="flex justify-between">
                    <span>{h.day}</span>
                    <span>{h.closed ? "Fechado" : `${h.open} às ${h.close}`}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-3xl border border-cream/10 bg-panel p-5">
              <h3 className="font-extrabold">Áreas de entrega</h3>
              <ul className="mt-2 space-y-1 text-sm text-sand">
                {state.zones.filter((z) => z.active).map((z) => (
                  <li key={z.id} className="flex justify-between gap-3">
                    <span>{z.name}</span>
                    <span className="shrink-0">{money(z.fee)} · {z.eta}</span>
                  </li>
                ))}
                <li className="flex justify-between">
                  <span>Retirada no balcão</span>
                  <span>Grátis</span>
                </li>
              </ul>
            </div>
          </section>

          <p className="mt-6 rounded-2xl border border-dashed border-brasa2/40 bg-panel px-4 py-3 text-sm text-brasa2">
            Projeto demonstrativo — empresa fictícia criada por Gabriel Suenaga
            para portfólio. Explore a loja e a{" "}
            <button onClick={onGoAdmin} className="font-extrabold underline">
              área do lojista
            </button>
            ; seus dados ficam só no seu navegador.
          </p>
        </main>
      )}

      {view === "cardapio" && (
        <main className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6">
          <p className="text-xs font-extrabold tracking-[0.22em] text-brasa">CARDÁPIO</p>
          <h2 className="mt-1 text-3xl font-black">Escolha, adicione e envie</h2>
          <p className="mt-1 text-sand">
            Preço e estoque atualizados — item esgotado não entra no pedido.
          </p>
          <div className="mt-5">{searchBox("Buscar no cardápio…")}</div>
          <div className="mt-4">{categoryChips(category, setCategory, true)}</div>
          <section className="py-6" aria-label="Itens do cardápio">
            {menuVisible.length === 0 ? (
              <EmptyState title="Nada encontrado por aqui" hint="Tente outro termo de busca ou categoria." />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {menuVisible.map((p) => (
                  <ProductCard key={p.id} {...cardProps(p)} />
                ))}
              </div>
            )}
          </section>
        </main>
      )}

      {view === "pedidos" && (
        <OrdersView
          toast={toast}
          onLogin={() => setLoginOpen(true)}
          onRepeat={repeatOrder}
          onGoMenu={() => go("cardapio")}
        />
      )}

      {view === "conta" && (
        <AccountView
          toast={toast}
          onLogin={() => openLogin()}
          onCreateAccount={() => openLogin(true)}
          onCompleteRegistration={() => {
            setRegistrationFromCheckout(false);
            setRegistrationOpen(true);
          }}
          onGoOrders={() => go("pedidos")}
          onOpenProduct={openDetail}
          onQuickAdd={quickAdd}
          onToggleFavorite={handleToggleFavorite}
        />
      )}

      {/* Barra de carrinho (acima da navegação inferior no mobile) */}
      {cartCount > 0 && !cartOpen && (
        <button
          onClick={openCart}
          className="fixed inset-x-4 bottom-24 z-[60] flex items-center justify-between rounded-full bg-brasa px-5 py-4 font-extrabold text-[#1c1005] shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-80"
        >
          <span className="inline-flex items-center gap-2">
            <IconCart className="h-5 w-5" />
            Ver pedido · {cartCount} {cartCount === 1 ? "item" : "itens"}
          </span>
          <span>{money(subtotal)}</span>
        </button>
      )}

      {/* Navegação inferior flutuante (mobile) */}
      <nav
        aria-label="Navegação da loja"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[65] mx-auto max-w-md rounded-full border border-cream/15 bg-panel/95 p-1.5 shadow-2xl backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-4">
          {NAV.map(({ id, label, Icon }) => {
            const active = view === id;
            return (
              <button
                key={id}
                onClick={() => go(id)}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 rounded-full px-1 py-2 text-[11px] font-extrabold transition ${
                  active ? "bg-brasa text-[#1c1005]" : "text-sand"
                }`}
              >
                {id === "conta" && account ? (
                  <Avatar account={account} size="h-6 w-6 text-[10px]" />
                ) : (
                  <Icon className="h-6 w-6" />
                )}
                <span className="max-w-full truncate">
                  {id === "conta" && account ? firstName : label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {detail && (
        <ProductDetail
          product={detail}
          alreadyInCart={cartQtyByProduct.get(detail.id) ?? 0}
          favorite={account?.favoriteProductIds.includes(detail.id) ?? false}
          onToggleFavorite={() => handleToggleFavorite(detail)}
          onClose={() => setDetail(null)}
          onAdd={(line) => {
            addToCart(line);
            setDetail(null);
          }}
        />
      )}

      {loginOpen && (
        <LoginModal onClose={() => setLoginOpen(false)} toast={toast} initialCreating={loginCreating} />
      )}

      {registrationOpen && account && !accountComplete && (
        <RegistrationSheet
          key={account.id}
          account={account}
          toast={toast}
          fromCheckout={registrationFromCheckout}
          onClose={() => {
            setRegistrationOpen(false);
            if (!registrationFromCheckout)
              setRegistrationDismissedFor(account.id);
          }}
          onComplete={() => {
            setRegistrationOpen(false);
            setRegistrationDismissedFor(null);
            if (!registrationFromCheckout) go("conta");
            setRegistrationFromCheckout(false);
          }}
        />
      )}

      {cartOpen && (
        <CartDrawer
          mesa={mesa}
          origin={origin}
          onSuggest={(product) => addToCart({ productId: product.id, qty: 1, extraIds: [] })}
          onLogin={() => setLoginOpen(true)}
          onRequireRegistration={() => {
            setRegistrationFromCheckout(true);
            setRegistrationOpen(true);
          }}
          cart={cart}
          setCart={setCart}
          lineUnit={lineUnit}
          subtotal={subtotal}
          onClose={() => setCartOpen(false)}
          onConfirmed={(order) => {
            setCart([]);
            setCartOpen(false);
            setConfirmed(order);
          }}
          placeOrder={placeOrder}
          toast={toast}
        />
      )}

      {confirmed && (
        <Modal title="Pedido confirmado" onClose={() => setConfirmed(null)}>
          <div className="space-y-3 text-sand">
            <p>
              Código do pedido:{" "}
              <strong className="text-xl text-cream">{confirmed.code}</strong>
            </p>
            <p>
              Total de <strong className="text-cream">{money(confirmed.total)}</strong> ·{" "}
              {confirmed.scheduledFor
                ? `agendado para ${new Date(confirmed.scheduledFor).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
                : confirmed.mode === "mesa"
                  ? `mesa ${confirmed.tableNumber ?? ""} — já caiu na cozinha`
                  : confirmed.mode === "entrega"
                    ? `entrega em ${settings.etaDefault}`
                    : "retirada no balcão"}
              .{" "}
              {confirmed.customerId
                ? "Ele já está no histórico da sua conta, na aba Pedidos."
                : "Guarde o código e o telefone para acompanhar na aba Pedidos."}
            </p>
            {(confirmed.cashbackEarned ?? 0) > 0 && (
              <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-400">
                <IconWallet className="shrink-0" />
                Você vai ganhar {money(confirmed.cashbackEarned!)} de cashback quando o pedido for entregue.
              </p>
            )}
            {confirmed.payment === "pix" && (
              <p className="rounded-xl bg-coal px-4 py-3 text-sm">
                Chave Pix (demonstração):{" "}
                <strong className="text-cream">{settings.pixKey}</strong>
              </p>
            )}
            <div className="flex flex-wrap gap-3 pt-1">
              <a
                className={btnPrimary}
                target="_blank"
                onClick={() => track("Contact", { value: confirmed.total, detail: `WhatsApp do pedido ${confirmed.code}` })}
                rel="noreferrer"
                href={`https://wa.me/${settings.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(
                  `Olá, ${settings.storeName}! Fiz o pedido ${confirmed.code} pelo cardápio online. Total: ${money(confirmed.total)}.`,
                )}`}
              >
                Enviar pelo WhatsApp
              </a>
              <button
                className={btnGhost}
                onClick={() => {
                  setConfirmed(null);
                  go("pedidos");
                }}
              >
                Acompanhar pedido
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
