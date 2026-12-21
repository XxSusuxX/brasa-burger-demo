"use client";

import React, { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import {
  currentAccount,
  defaultAddress,
  digits,
  formatPhone,
  isAccountComplete,
  loyaltyBalanceFor,
  saveAddress,
  upsertAccountAndLogin,
} from "@/lib/account";
import type { Order, OrderOrigin, Product, SavedAddress } from "@/lib/types";
import { formatAddress, isStoreOpen, money, productPrice, todayHoursLabel, uid } from "@/lib/types";
import { EmptyState, Field, btnGhost, btnPrimary, inputCls } from "../ui";
import { Avatar, GoogleG, IconPin, type CartLine } from "./shared";

interface AddressForm {
  label: string;
  street: string;
  number: string;
  district: string;
  complement: string;
  reference: string;
}

const emptyAddress: AddressForm = {
  label: "Casa",
  street: "",
  number: "",
  district: "",
  complement: "",
  reference: "",
};

export default function CartDrawer({
  mesa,
  origin,
  onSuggest,
  onLogin,
  onRequireRegistration,
  cart,
  setCart,
  lineUnit,
  subtotal,
  onClose,
  onConfirmed,
  placeOrder,
  toast,
}: {
  mesa: number | null;
  origin: OrderOrigin;
  onSuggest: (product: Product) => void;
  onLogin: () => void;
  /** Logado com cadastro incompleto tentou finalizar: abre o cadastro. */
  onRequireRegistration: () => void;
  cart: CartLine[];
  setCart: React.Dispatch<React.SetStateAction<CartLine[]>>;
  lineUnit: (line: CartLine) => number;
  subtotal: number;
  onClose: () => void;
  onConfirmed: (order: Order) => void;
  placeOrder: ReturnType<typeof useStore>["placeOrder"];
  toast: (msg: string) => void;
}) {
  const { state, update, track } = useStore();
  const { settings } = state;
  const open = isStoreOpen(settings);
  const zones = state.zones.filter((z) => z.active);
  const account = currentAccount(state);

  const [mode, setMode] = useState<"entrega" | "retirada">(
    settings.deliveryEnabled ? "entrega" : "retirada",
  );
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [name, setName] = useState(account?.name.replace(/ \(demo\)/i, "") ?? "");
  const [phone, setPhone] = useState(formatPhone(account?.phone ?? ""));
  const [email, setEmail] = useState(account?.email ?? "");
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    defaultAddress(account)?.id ?? null,
  );
  const [useNewAddress, setUseNewAddress] = useState(!account || account.addresses.length === 0);
  const [addressForm, setAddressForm] = useState<AddressForm>(emptyAddress);
  const [saveNewAddress, setSaveNewAddress] = useState(true);
  const [createAccount, setCreateAccount] = useState(false);
  const [payment, setPayment] = useState<Order["payment"]>("pix");
  const [changeFor, setChangeFor] = useState("");
  const [obs, setObs] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [when, setWhen] = useState<"agora" | "agendar">("agora");
  const [scheduledFor, setScheduledFor] = useState("");
  const [useCashback, setUseCashback] = useState(true);

  // Quando o cliente entra durante o checkout, pré-preenche tudo.
  useEffect(() => {
    if (!account) return;
    setName((prev) => prev || account.name.replace(/ \(demo\)/i, ""));
    setPhone((prev) => prev || formatPhone(account.phone));
    setEmail((prev) => prev || account.email);
    const def = defaultAddress(account);
    if (def) {
      setSelectedAddressId(def.id);
      setUseNewAddress(false);
      if (def.zoneId) setZoneId(def.zoneId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id]);

  const effectiveMode = mesa != null ? "mesa" : mode;
  const selectedAddress: SavedAddress | null =
    account && !useNewAddress
      ? account.addresses.find((a) => a.id === selectedAddressId) ?? defaultAddress(account)
      : null;
  const effectiveZoneId = selectedAddress?.zoneId ?? zoneId;
  const zone = zones.find((z) => z.id === effectiveZoneId) ?? zones[0];
  const fee = effectiveMode === "entrega" ? zone?.fee ?? 0 : 0;
  const minOrder =
    effectiveMode === "entrega" ? zone?.minOrder ?? settings.minOrderDefault : 0;

  const phoneDigits = digits(phone);
  const loyaltyAccount = state.loyalty.find((a) => a.phone === phoneDigits);
  const loyaltyBalance = loyaltyBalanceFor(state, phone);

  const suggestCats = state.categories
    .filter((c) => /bebida|acompanhamento|sobremesa/i.test(c.name))
    .map((c) => c.id);
  const suggestions = state.products
    .filter(
      (p) =>
        p.active &&
        p.stock > 0 &&
        suggestCats.includes(p.categoryId) &&
        !cart.some((l) => l.productId === p.id),
    )
    .slice(0, 4);

  // Carrinho abandonado: registra para recuperação quando há telefone válido
  useEffect(() => {
    if (cart.length === 0 || phoneDigits.length < 10) return;
    const timer = setTimeout(() => {
      update((draft) => {
        const summary = cart
          .map((l) => `${l.qty}× ${draft.products.find((x) => x.id === l.productId)?.name ?? "item"}`)
          .join(", ");
        const existing = draft.abandonedCarts.find(
          (c) => digits(c.phone) === phoneDigits && !c.demo,
        );
        if (existing) {
          existing.name = name.trim() || existing.name;
          existing.summary = summary;
          existing.total = Math.round(subtotal * 100) / 100;
          existing.originLabel = origin.label;
          existing.updatedAt = new Date().toISOString();
        } else {
          draft.abandonedCarts.unshift({
            id: uid(),
            name: name.trim() || "Cliente do cardápio",
            phone: phoneDigits,
            summary,
            total: Math.round(subtotal * 100) / 100,
            originLabel: origin.label,
            updatedAt: new Date().toISOString(),
          });
        }
        return draft;
      });
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, phoneDigits, name, subtotal]);

  const coupon = couponCode
    ? state.coupons.find((c) => c.code.toUpperCase() === couponCode.toUpperCase())
    : undefined;
  const discount = coupon
    ? coupon.type === "percent"
      ? Math.min(subtotal, (subtotal * coupon.value) / 100)
      : Math.min(subtotal, coupon.value)
    : 0;
  const cashbackUsed = useCashback
    ? Math.min(loyaltyBalance, Math.max(0, subtotal - discount))
    : 0;
  const total = Math.max(0, subtotal - discount - cashbackUsed) + fee;

  function validateCoupon(code: string): string | null {
    const found = state.coupons.find(
      (c) => c.code.toUpperCase() === code.trim().toUpperCase(),
    );
    if (!found || !found.active) return "Cupom inválido ou inativo.";
    if (found.expiresAt < new Date().toISOString().slice(0, 10))
      return "Este cupom já venceu.";
    if (found.usageLimit != null && found.usedCount >= found.usageLimit)
      return "Este cupom atingiu o limite de usos.";
    if (subtotal < found.minOrder)
      return `Cupom válido para pedidos a partir de ${money(found.minOrder)}.`;
    return null;
  }

  function applyCoupon() {
    const problem = validateCoupon(couponInput);
    if (problem) {
      setError(problem);
      setCouponCode(null);
      return;
    }
    setError(null);
    setCouponCode(couponInput.trim().toUpperCase());
    toast("Cupom aplicado");
  }

  function changeQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.key !== key) return line;
          const product = state.products.find((p) => p.id === line.productId);
          const others = prev
            .filter((l) => l.key !== key && l.productId === line.productId)
            .reduce((s, l) => s + l.qty, 0);
          const max = product ? Math.max(0, product.stock - others) : line.qty;
          return { ...line, qty: Math.min(max, line.qty + delta) };
        })
        .filter((line) => line.qty > 0),
    );
  }

  function submit() {
    // Detector: logado só finaliza com cadastro completo. Visitante sem
    // conta continua podendo pedir (com convite para cadastrar).
    if (account && !isAccountComplete(account)) {
      setError(
        "Falta completar seu cadastro para finalizar com a conta — leva menos de um minuto.",
      );
      onRequireRegistration();
      return;
    }
    setError(null);
    if (!open && when === "agora")
      return setError("A loja está fechada agora. Agende para o horário de funcionamento ou volte mais tarde.");
    if (when === "agendar") {
      if (!scheduledFor) return setError("Escolha a data e o horário do agendamento.");
      const whenDate = new Date(scheduledFor);
      if (Number.isNaN(whenDate.getTime()) || whenDate.getTime() < Date.now() + 10 * 60000)
        return setError("Agende para pelo menos 10 minutos a partir de agora.");
      const dayHours = settings.hours[whenDate.getDay()];
      const minutes = whenDate.getHours() * 60 + whenDate.getMinutes();
      const [oh, om] = (dayHours?.open ?? "0:0").split(":").map(Number);
      const [ch, cm] = (dayHours?.close ?? "0:0").split(":").map(Number);
      if (!dayHours || dayHours.closed || minutes < oh * 60 + om || minutes > ch * 60 + cm)
        return setError(
          `Nesse dia/horário a loja não funciona (${dayHours?.day ?? ""}: ${dayHours?.closed ? "fechado" : `${dayHours?.open} às ${dayHours?.close}`}).`,
        );
    }
    if (cart.length === 0) return setError("Seu pedido está vazio.");
    if (!name.trim()) return setError("Informe seu nome para identificarmos o pedido.");
    if (phoneDigits.length < 10)
      return setError("Informe um telefone/WhatsApp válido com DDD.");
    if (effectiveMode === "entrega" && !zone) return setError("Escolha a zona de entrega.");

    let deliveryAddress: string | undefined;
    let deliveryAddressId: string | undefined;
    if (effectiveMode === "entrega") {
      if (selectedAddress) {
        deliveryAddress = formatAddress(selectedAddress);
        deliveryAddressId = selectedAddress.id;
      } else {
        if (addressForm.street.trim().length < 3 || !addressForm.number.trim() || addressForm.district.trim().length < 2)
          return setError("Informe rua, número e bairro para a entrega.");
        deliveryAddress = formatAddress({
          id: "novo",
          label: addressForm.label,
          street: addressForm.street.trim(),
          number: addressForm.number.trim(),
          district: addressForm.district.trim(),
          complement: addressForm.complement.trim() || undefined,
          reference: addressForm.reference.trim() || undefined,
          zoneId: zone?.id,
          isDefault: false,
        });
      }
    }
    if (!account && createAccount && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError("Para salvar seus dados, informe um e-mail válido.");
    if (subtotal < minOrder)
      return setError(
        `Pedido mínimo de ${money(minOrder)} para esta zona. Faltam ${money(minOrder - subtotal)}.`,
      );
    if (couponCode) {
      const problem = validateCoupon(couponCode);
      if (problem) return setError(problem);
    }
    const byProduct = new Map<string, number>();
    for (const line of cart)
      byProduct.set(line.productId, (byProduct.get(line.productId) ?? 0) + line.qty);
    for (const [productId, qty] of byProduct) {
      const product = state.products.find((p) => p.id === productId);
      if (!product || qty > product.stock)
        return setError(`Estoque insuficiente de ${product?.name ?? "um item"}. Ajuste o pedido.`);
    }

    // Conta: logado usa a sua; visitante pode salvar os dados criando conta.
    let customerId = account?.id;
    if (!account && createAccount) {
      update((draft) => {
        const created = upsertAccountAndLogin(draft, {
          name: name.trim(),
          email: email.trim(),
          phone: phoneDigits,
          provider: "cadastro",
        });
        customerId = created.id;
        if (effectiveMode === "entrega" && !selectedAddress) {
          const saved = saveAddress(draft, created.id, {
            label: addressForm.label.trim() || "Casa",
            street: addressForm.street.trim(),
            number: addressForm.number.trim(),
            district: addressForm.district.trim(),
            complement: addressForm.complement.trim() || undefined,
            reference: addressForm.reference.trim() || undefined,
            zoneId: zone?.id,
            isDefault: true,
          });
          deliveryAddressId = saved?.id;
        }
        return draft;
      });
    } else if (account && effectiveMode === "entrega" && !selectedAddress && saveNewAddress) {
      update((draft) => {
        const saved = saveAddress(draft, account.id, {
          label: addressForm.label.trim() || "Casa",
          street: addressForm.street.trim(),
          number: addressForm.number.trim(),
          district: addressForm.district.trim(),
          complement: addressForm.complement.trim() || undefined,
          reference: addressForm.reference.trim() || undefined,
          zoneId: zone?.id,
          isDefault: account.addresses.length === 0,
        });
        deliveryAddressId = saved?.id;
        return draft;
      });
    }

    const order = placeOrder({
      customerName: name.trim(),
      phone: phoneDigits,
      customerId,
      addressId: deliveryAddressId,
      mode: effectiveMode,
      channel: mesa != null ? "mesa" : "cardapio",
      origin,
      tableNumber: mesa ?? undefined,
      scheduledFor: when === "agendar" ? new Date(scheduledFor).toISOString() : undefined,
      cashbackUsed: cashbackUsed > 0 ? Math.round(cashbackUsed * 100) / 100 : undefined,
      zoneId: effectiveMode === "entrega" ? zone?.id : undefined,
      zoneName: effectiveMode === "entrega" ? zone?.name : undefined,
      address: deliveryAddress,
      payment,
      changeFor:
        payment === "dinheiro" && changeFor ? Number(changeFor.replace(",", ".")) : undefined,
      obs: obs.trim() || undefined,
      items: cart.map((line) => {
        const product = state.products.find((p) => p.id === line.productId)!;
        return {
          productId: product.id,
          name: product.name,
          unitPrice: productPrice(product),
          cost: product.cost ?? 0,
          qty: line.qty,
          extras: line.extraIds.map((id) => {
            const extra = state.extras.find((e) => e.id === id)!;
            return { name: extra.name, price: extra.price };
          }),
          point: line.point,
          obs: line.obs,
        };
      }),
      subtotal,
      discount,
      fee,
      total,
      couponCode: couponCode ?? undefined,
    });
    try { window.localStorage.setItem("brasa-burger-phone", phone); } catch { /* ignore */ }
    track("Purchase", {
      value: order.total,
      content_ids: order.items.map((i) => i.productId),
      num_items: order.items.reduce((sum, i) => sum + i.qty, 0),
      detail: `Pedido ${order.code} · origem ${origin.label}`,
    });
    onConfirmed(order);
  }

  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} aria-hidden />
      <aside
        aria-label="Seu pedido"
        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-cream/15 bg-panel"
      >
        <div className="flex items-center justify-between border-b border-cream/10 p-5">
          <h3 className="text-lg font-extrabold">Seu pedido</h3>
          <button
            onClick={onClose}
            aria-label="Fechar pedido"
            className="grid h-9 w-9 place-items-center rounded-full border border-cream/20 text-lg"
          >
            ×
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {!open && when === "agora" && (
            <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              A loja está fechada agora ({todayHoursLabel(settings).toLowerCase()}).
              Você pode agendar o pedido para o horário de funcionamento aqui embaixo.
            </p>
          )}
          {mesa != null && (
            <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 font-bold text-emerald-300">
              Pedido da Mesa {mesa} — sem taxa de entrega, cai direto na cozinha.
            </p>
          )}

          {account ? (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3">
              <Avatar account={account} />
              <p className="min-w-0 text-sm">
                <strong className="block truncate">Olá, {account.name.replace(/ \(demo\)/i, "")}!</strong>
                <span className="text-sand">
                  {isAccountComplete(account)
                    ? "Dados e endereços salvos na sua conta."
                    : "Falta completar seu cadastro para finalizar com a conta."}
                </span>
              </p>
              {!isAccountComplete(account) && (
                <button
                  onClick={onRequireRegistration}
                  className="ml-auto shrink-0 rounded-full bg-brasa px-4 py-2 text-sm font-extrabold text-[#1c1005] transition hover:bg-brasa2"
                >
                  Completar cadastro
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-cream/15 bg-coal px-4 py-4">
              <p className="font-extrabold">Peça sem digitar tudo de novo</p>
              <p className="mt-0.5 text-sm text-sand">
                Entre em 1 toque e a gente preenche nome, telefone e endereço.
                Ou continue como visitante, sem problema.
              </p>
              <button
                onClick={onLogin}
                className="mt-3 inline-flex items-center gap-2.5 rounded-full bg-cream px-5 py-2.5 font-extrabold text-[#1c1005] transition hover:bg-white"
              >
                <GoogleG className="h-5 w-5" /> Entrar com Google
              </button>
            </div>
          )}

          {cart.length === 0 ? (
            <EmptyState title="Seu pedido está vazio" hint="Escolha algo no cardápio para começar." />
          ) : (
            <div className="space-y-3">
              {cart.map((line) => {
                const product = state.products.find((p) => p.id === line.productId);
                if (!product) return null;
                const extraNames = line.extraIds
                  .map((id) => state.extras.find((e) => e.id === id)?.name)
                  .filter(Boolean)
                  .join(", ");
                return (
                  <div key={line.key} className="rounded-2xl bg-panel2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-extrabold leading-snug">{product.name}</h4>
                        <p className="text-sm text-sand">
                          {[line.point, extraNames, line.obs].filter(Boolean).join(" · ") ||
                            money(lineUnit(line)) + " cada"}
                        </p>
                      </div>
                      <strong>{money(lineUnit(line) * line.qty)}</strong>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <button aria-label="Diminuir" onClick={() => changeQty(line.key, -1)} className="grid h-8 w-8 place-items-center rounded-full border border-cream/20 font-black">−</button>
                      <strong className="min-w-5 text-center">{line.qty}</strong>
                      <button aria-label="Aumentar" onClick={() => changeQty(line.key, 1)} className="grid h-8 w-8 place-items-center rounded-full border border-cream/20 font-black">+</button>
                      <button onClick={() => setCart((prev) => prev.filter((l) => l.key !== line.key))} className="ml-auto text-sm font-bold text-red-400 hover:underline">
                        Remover
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {cart.length > 0 && suggestions.length > 0 && (
            <div>
              <span className="mb-2 block text-sm font-semibold text-sand">Complete seu pedido</span>
              <div className="grid grid-cols-2 gap-2">
                {suggestions.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onSuggest(p)}
                    className="flex items-center gap-2.5 rounded-2xl bg-panel2 p-2.5 text-left transition hover:border hover:border-brasa"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image} alt={p.name} loading="lazy" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                    <span className="min-w-0 flex-1">
                      <strong className="block text-[13px] leading-tight line-clamp-2">{p.name}</strong>
                      <span className="whitespace-nowrap text-sm font-bold text-brasa2">+ {money(productPrice(p))}</span>
                    </span>
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brasa font-black text-[#1c1005]">+</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mesa == null && (
            <div>
              <span className="mb-2 block text-sm font-semibold text-sand">Como você quer receber?</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  disabled={!settings.deliveryEnabled}
                  onClick={() => setMode("entrega")}
                  className={`rounded-xl border px-3 py-3 font-extrabold disabled:opacity-30 ${mode === "entrega" ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}
                >
                  Entrega
                </button>
                <button
                  disabled={!settings.pickupEnabled}
                  onClick={() => setMode("retirada")}
                  className={`rounded-xl border px-3 py-3 font-extrabold disabled:opacity-30 ${mode === "retirada" ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}
                >
                  Retirada · grátis
                </button>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Seu nome">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Maria Silva" className={inputCls} autoComplete="name" />
            </Field>
            <Field label="Telefone / WhatsApp">
              <input value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} name="tel" placeholder="(44) 99999-9999" className={inputCls} inputMode="tel" autoComplete="tel" />
            </Field>
          </div>

          {effectiveMode === "entrega" && (
            <div className="space-y-3">
              <span className="block text-sm font-semibold text-sand">Endereço de entrega</span>
              {account && account.addresses.length > 0 && (
                <div className="space-y-2" role="radiogroup" aria-label="Endereços salvos">
                  {account.addresses.map((a) => {
                    const active = !useNewAddress && selectedAddress?.id === a.id;
                    return (
                      <button
                        key={a.id}
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setUseNewAddress(false);
                          setSelectedAddressId(a.id);
                          if (a.zoneId) setZoneId(a.zoneId);
                        }}
                        className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left transition ${active ? "border-brasa bg-brasa/10" : "border-cream/15 bg-coal hover:border-brasa/60"}`}
                      >
                        <IconPin className={`mt-0.5 shrink-0 ${active ? "text-brasa2" : "text-sand"}`} />
                        <span className="min-w-0">
                          <strong className="block">
                            {a.label}
                            {a.isDefault && <span className="ml-2 rounded-full bg-brasa/20 px-2 py-0.5 text-[11px] font-extrabold text-brasa2">PADRÃO</span>}
                          </strong>
                          <span className="block text-sm text-sand">{formatAddress(a)}</span>
                          <span className="block text-xs text-sand">
                            {zones.find((z) => z.id === a.zoneId)?.name ?? "Zona a confirmar"} · taxa {money(zones.find((z) => z.id === a.zoneId)?.fee ?? 0)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  <button
                    onClick={() => setUseNewAddress(true)}
                    aria-pressed={useNewAddress}
                    className={`w-full rounded-2xl border border-dashed px-4 py-3 text-left font-bold transition ${useNewAddress ? "border-brasa text-brasa2" : "border-cream/25 text-sand hover:border-brasa"}`}
                  >
                    + Usar outro endereço
                  </button>
                </div>
              )}

              {(useNewAddress || !account || account.addresses.length === 0) && (
                <div className="space-y-3 rounded-2xl bg-coal p-4">
                  <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
                    <Field label="Rua / avenida">
                      <input value={addressForm.street} onChange={(e) => setAddressForm({ ...addressForm, street: e.target.value })} placeholder="Ex.: Rua Exemplo" className={inputCls} autoComplete="street-address" />
                    </Field>
                    <Field label="Número">
                      <input value={addressForm.number} onChange={(e) => setAddressForm({ ...addressForm, number: e.target.value })} placeholder="123" className={inputCls} />
                    </Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Bairro">
                      <input value={addressForm.district} onChange={(e) => setAddressForm({ ...addressForm, district: e.target.value })} placeholder="Ex.: Centro" className={inputCls} />
                    </Field>
                    <Field label="Complemento (opcional)">
                      <input value={addressForm.complement} onChange={(e) => setAddressForm({ ...addressForm, complement: e.target.value })} placeholder="Apto, casa, bloco…" className={inputCls} />
                    </Field>
                  </div>
                  <Field label="Ponto de referência (opcional)">
                    <input value={addressForm.reference} onChange={(e) => setAddressForm({ ...addressForm, reference: e.target.value })} placeholder="Ex.: portão laranja, perto da praça" className={inputCls} />
                  </Field>
                  <Field label="Zona de entrega">
                    <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className={inputCls}>
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name} — {money(z.fee)} · {z.eta}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {account && (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Apelido do endereço">
                          <input value={addressForm.label} onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })} placeholder="Casa, Trabalho…" className={inputCls} />
                        </Field>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2.5 font-semibold">
                        <input type="checkbox" checked={saveNewAddress} onChange={(e) => setSaveNewAddress(e.target.checked)} className="h-5 w-5 accent-[#ff7a1a]" />
                        Salvar este endereço na minha conta
                      </label>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {!account && (
            <div className="rounded-2xl bg-coal px-4 py-3">
              <label className="flex cursor-pointer items-start gap-2.5 font-semibold">
                <input type="checkbox" checked={createAccount} onChange={(e) => setCreateAccount(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#ff7a1a]" />
                <span>
                  Salvar meus dados para o próximo pedido
                  <span className="block text-sm font-normal text-sand">
                    Cria sua conta com nome, telefone e endereço — sem senha nesta demonstração.
                  </span>
                </span>
              </label>
              {createAccount && (
                <div className="mt-3">
                  <Field label="E-mail da conta">
                    <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" className={inputCls} autoComplete="email" inputMode="email" />
                  </Field>
                </div>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Forma de pagamento">
              <select value={payment} onChange={(e) => setPayment(e.target.value as Order["payment"])} className={inputCls}>
                {settings.payments.pix && <option value="pix">Pix</option>}
                {settings.payments.cartao && <option value="cartao">Cartão na entrega/retirada</option>}
                {settings.payments.dinheiro && <option value="dinheiro">Dinheiro</option>}
              </select>
            </Field>
            {payment === "dinheiro" && (
              <Field label="Troco para (opcional)">
                <input value={changeFor} onChange={(e) => setChangeFor(e.target.value)} placeholder="Ex.: 50" inputMode="decimal" className={inputCls} />
              </Field>
            )}
          </div>

          <Field label="Observações gerais (opcional)">
            <textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} placeholder="Ex.: interfone quebrado, chamar no WhatsApp…" className={inputCls} />
          </Field>

          <div>
            <span className="mb-2 block text-sm font-semibold text-sand">Quando?</span>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setWhen("agora")} className={`rounded-xl border px-3 py-3 font-extrabold ${when === "agora" ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}>
                Pedir agora
              </button>
              <button onClick={() => setWhen("agendar")} className={`rounded-xl border px-3 py-3 font-extrabold ${when === "agendar" ? "border-brasa bg-brasa text-[#1c1005]" : "border-cream/15 text-sand"}`}>
                Agendar
              </button>
            </div>
            {when === "agendar" && (
              <div className="mt-3">
                <Field label="Data e horário (dentro do funcionamento)">
                  <input type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} className={inputCls} />
                </Field>
              </div>
            )}
          </div>

          {settings.loyalty.enabled && loyaltyBalance > 0 && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
              <span className="font-bold text-emerald-300">
                Você tem {money(loyaltyBalance)} de {settings.loyalty.mode === "cashback" ? "cashback" : `saldo (${loyaltyAccount?.points ?? 0} pontos)`}
                <span className="block text-sm font-semibold text-emerald-200/80">
                  Usar {money(Math.min(loyaltyBalance, Math.max(0, subtotal - discount)))} de desconto neste pedido
                </span>
              </span>
              <input type="checkbox" checked={useCashback} onChange={(e) => setUseCashback(e.target.checked)} className="h-6 w-6 shrink-0 accent-emerald-500" />
            </label>
          )}

          <div>
            <span className="mb-2 block text-sm font-semibold text-sand">Cupom de desconto</span>
            <div className="flex gap-2">
              <input value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="Ex.: BRASA10" className={inputCls} />
              <button onClick={applyCoupon} className={`${btnGhost} shrink-0`}>Aplicar</button>
            </div>
            {couponCode && discount > 0 && (
              <p className="mt-2 text-sm font-bold text-emerald-400">
                Cupom {couponCode} aplicado: −{money(discount)}
              </p>
            )}
          </div>

          <div className="space-y-1.5 border-t border-cream/10 pt-4 text-sand">
            <div className="flex justify-between"><span>Subtotal</span><span>{money(subtotal)}</span></div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-400"><span>Desconto</span><span>−{money(discount)}</span></div>
            )}
            {cashbackUsed > 0 && (
              <div className="flex justify-between text-emerald-400"><span>Cashback usado</span><span>−{money(cashbackUsed)}</span></div>
            )}
            <div className="flex justify-between">
              <span>{effectiveMode === "entrega" ? "Taxa de entrega" : effectiveMode === "mesa" ? "Mesa" : "Retirada"}</span>
              <span>{money(fee)}</span>
            </div>
            {minOrder > 0 && subtotal < minOrder && cart.length > 0 && (
              <p className="text-sm text-amber-400">
                Faltam {money(minOrder - subtotal)} para o pedido mínimo de {money(minOrder)}.
              </p>
            )}
            <div className="flex justify-between pt-1 text-lg font-black text-cream">
              <span>Total</span><span>{money(total)}</span>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">
              {error}
            </p>
          )}
        </div>

        <div className="border-t border-cream/10 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <button onClick={submit} disabled={cart.length === 0} className={`${btnPrimary} w-full py-4 text-base`}>
            Confirmar pedido · {money(total)}
          </button>
          <p className="mt-2 text-center text-xs text-sand">
            Demonstração: nenhum pedido real é enviado e nenhum pagamento é cobrado.
          </p>
        </div>
      </aside>
    </div>
  );
}
