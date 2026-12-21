"use client";

import React, { useState } from "react";
import { useStore } from "@/lib/store";
import {
  accountCompleteness,
  currentAccount,
  digits,
  formatPhone,
  loyaltyBalanceFor,
  logout,
  removeAddress,
  saveAddress,
} from "@/lib/account";
import { googleSignOut } from "@/lib/google-auth";
import type { Product, SavedAddress } from "@/lib/types";
import { formatAddress, money } from "@/lib/types";
import { EmptyState, Field, btnGhost, btnPrimary, inputCls } from "../ui";
import { GoogleLoginButton } from "./LoginModal";
import ProductCard from "./ProductCard";
import { Avatar, IconHeart, IconPin, IconReceipt, IconWallet } from "./shared";

export default function AccountView({
  toast,
  onLogin,
  onCreateAccount,
  onCompleteRegistration,
  onGoOrders,
  onOpenProduct,
  onQuickAdd,
  onToggleFavorite,
}: {
  toast: (msg: string) => void;
  onLogin: () => void;
  onCreateAccount: () => void;
  onCompleteRegistration: () => void;
  onGoOrders: () => void;
  onOpenProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onToggleFavorite: (product: Product) => void;
}) {
  const { state, update } = useStore();
  const account = currentAccount(state);
  const [phone, setPhone] = useState<string | null>(null);
  const [editingAddress, setEditingAddress] = useState<SavedAddress | "novo" | null>(null);

  if (!account) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 pb-6 pt-6 sm:px-6">
        <p className="text-xs font-extrabold tracking-[0.22em] text-brasa">CONTA</p>
        <h2 className="mt-1 text-3xl font-black">Peça em segundos, sem redigitar</h2>
        <div className="mt-6 rounded-3xl border border-cream/10 bg-panel p-6 text-center sm:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=900&auto=format&fit=crop"
            alt="Burger artesanal da Brasa"
            className="mx-auto aspect-[16/9] w-full max-w-md rounded-3xl object-cover"
          />
          <h3 className="mt-6 text-xl font-black">Entre em 1 toque</h3>
          <p className="mx-auto mt-1 max-w-md text-sand">
            Nome, telefone, endereços, favoritos e cashback salvos na sua
            conta. O próximo pedido sai sem preencher formulário.
          </p>
          <GoogleLoginButton onClick={onLogin} className="mt-5 w-full sm:w-auto" />
          <div>
            <button className={`${btnPrimary} mt-3 w-full sm:w-auto`} onClick={onCreateAccount}>
              Criar conta com e-mail
            </button>
          </div>
          <p className="mt-3 text-xs text-sand">
            Sem conta também dá para pedir como visitante, acompanhando pelo código.
          </p>
          <div className="mx-auto mt-6 grid max-w-lg gap-3 text-left sm:grid-cols-3">
            {[
              [IconPin, "Endereços salvos", "Casa e trabalho em 1 toque"],
              [IconWallet, "Cashback", "Saldo pronto no checkout"],
              [IconReceipt, "Histórico", "Repetir pedido sem código"],
            ].map(([Icon, title, text]) => {
              const I = Icon as typeof IconPin;
              return (
                <div key={title as string} className="rounded-2xl bg-coal p-4">
                  <I className="h-6 w-6 text-brasa2" />
                  <p className="mt-2 font-extrabold">{title as string}</p>
                  <p className="text-sm text-sand">{text as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  const balance = loyaltyBalanceFor(state, account.phone);
  const loyalty = state.loyalty.find((a) => a.phone === digits(account.phone));
  const favorites = state.products.filter(
    (p) => p.active && account.favoriteProductIds.includes(p.id),
  );
  const phoneValue = phone ?? formatPhone(account.phone);

  return (
    <section className="mx-auto w-full max-w-4xl px-4 pb-6 pt-6 sm:px-6">
      <p className="text-xs font-extrabold tracking-[0.22em] text-brasa">CONTA</p>
      <div className="mt-3 flex flex-wrap items-center gap-4 rounded-3xl border border-cream/10 bg-panel p-5">
        <Avatar account={account} size="h-16 w-16 text-xl" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-2xl font-black">{account.name}</h2>
          <p className="truncate text-sand">{account.email}</p>
          <p className="text-sm text-sand">
            {account.provider === "google"
              ? "Conta Google"
              : account.provider === "google-demo"
                ? "Conta de demonstração"
                : "Conta criada na loja"}
            {account.demo ? " · dados fictícios" : ""}
          </p>
        </div>
        <button
          className={btnGhost}
          onClick={() => {
            update((draft) => {
              logout(draft);
              return draft;
            });
            googleSignOut();
            toast("Você saiu da conta");
          }}
        >
          Sair
        </button>
      </div>

      {(() => {
        const completeness = accountCompleteness(account);
        return (
          <div
            className={`mt-4 rounded-3xl border p-5 ${
              completeness.complete
                ? "border-emerald-500/30 bg-emerald-500/5"
                : "border-amber-500/50 bg-amber-500/10"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold">
                  {completeness.complete
                    ? "Cadastro completo"
                    : "Cadastro incompleto"}
                </h3>
                <p className="mt-0.5 text-sm text-sand">
                  {completeness.complete
                    ? "Seus dados estão prontos para pedir em 1 toque."
                    : "Complete nome, telefone, endereço e a confirmação para finalizar pedidos com a conta."}
                </p>
              </div>
              {!completeness.complete && (
                <button className={btnPrimary} onClick={onCompleteRegistration}>
                  Completar cadastro
                </button>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                  account.emailVerified
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-cream/10 text-sand"
                }`}
              >
                {account.emailVerified
                  ? account.emailVerifiedVia === "google"
                    ? "✓ E-mail confirmado pelo Google"
                    : "✓ E-mail confirmado"
                  : "E-mail não confirmado"}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                  account.phoneVerified
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-cream/10 text-sand"
                }`}
              >
                {account.phoneVerified
                  ? "✓ Telefone confirmado"
                  : "Telefone não confirmado"}
              </span>
            </div>
          </div>
        );
      })()}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <p className="flex items-center gap-2 font-extrabold text-emerald-300">
            <IconWallet /> Seu cashback
          </p>
          <p className="mt-2 text-3xl font-black">{money(balance)}</p>
          <p className="mt-1 text-sm text-sand">
            {state.settings.loyalty.enabled
              ? state.settings.loyalty.mode === "cashback"
                ? `Você ganha ${state.settings.loyalty.cashbackPercent}% de volta a cada pedido entregue e usa como desconto no checkout.`
                : `${loyalty?.points ?? 0} pontos acumulados, usados como desconto no checkout.`
              : "O programa de fidelidade está pausado no momento."}
          </p>
        </div>
        <button
          onClick={onGoOrders}
          className="rounded-3xl border border-cream/10 bg-panel p-5 text-left transition hover:border-brasa"
        >
          <p className="flex items-center gap-2 font-extrabold">
            <IconReceipt className="text-brasa2" /> Meus pedidos
          </p>
          <p className="mt-2 text-sand">
            Acompanhe o pedido atual e repita o anterior em 1 toque.
          </p>
          <span className="mt-3 inline-block font-extrabold text-brasa2">Ver histórico →</span>
        </button>
      </div>

      <div className="mt-4 rounded-3xl border border-cream/10 bg-panel p-5">
        <h3 className="font-extrabold">Telefone / WhatsApp</h3>
        <p className="mt-1 text-sm text-sand">
          Usado no pedido e para o seu cashback. {account.phone ? "" : "Falta cadastrar para finalizar pedidos."}
        </p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <input
            value={phoneValue}
            onChange={(e) => setPhone(formatPhone(e.target.value))}
            placeholder="(44) 99999-9999"
            inputMode="tel"
            autoComplete="tel"
            aria-label="Telefone da conta"
            className={inputCls}
          />
          <button
            className={`${btnPrimary} shrink-0`}
            onClick={() => {
              if (digits(phoneValue).length < 10)
                return toast("Informe um telefone válido com DDD");
              update((draft) => {
                const a = draft.accounts.find((x) => x.id === account.id);
                if (a) {
                  if (a.phone !== digits(phoneValue)) a.phoneVerified = false;
                  a.phone = digits(phoneValue);
                }
                return draft;
              });
              setPhone(null);
              toast("Telefone salvo na conta");
            }}
          >
            Salvar telefone
          </button>
        </div>
      </div>

      <div className="mt-4 rounded-3xl border border-cream/10 bg-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-extrabold">
            <IconPin className="text-brasa2" /> Meus endereços
          </h3>
          <button className={btnGhost} onClick={() => setEditingAddress("novo")}>
            + Novo endereço
          </button>
        </div>
        {account.addresses.length === 0 && editingAddress !== "novo" ? (
          <p className="mt-3 text-sand">
            Nenhum endereço salvo ainda. Cadastre um para o checkout ficar em 1 toque.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {account.addresses.map((a) => (
              <div key={a.id} className="rounded-2xl bg-coal px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <strong>
                      {a.label}
                      {a.isDefault && (
                        <span className="ml-2 rounded-full bg-brasa/20 px-2 py-0.5 text-[11px] font-extrabold text-brasa2">
                          PADRÃO
                        </span>
                      )}
                    </strong>
                    <p className="text-sm text-sand">{formatAddress(a)}</p>
                    <p className="text-xs text-sand">
                      {state.zones.find((z) => z.id === a.zoneId)?.name ?? "Zona a confirmar no pedido"}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {!a.isDefault && (
                      <button
                        className="rounded-full border border-cream/20 px-3 py-1.5 text-sm font-bold hover:border-brasa"
                        onClick={() => {
                          update((draft) => {
                            saveAddress(draft, account.id, { ...a, isDefault: true });
                            return draft;
                          });
                          toast("Endereço padrão atualizado");
                        }}
                      >
                        Tornar padrão
                      </button>
                    )}
                    <button
                      className="rounded-full border border-cream/20 px-3 py-1.5 text-sm font-bold hover:border-brasa"
                      onClick={() => setEditingAddress(a)}
                    >
                      Editar
                    </button>
                    <button
                      className="rounded-full border border-red-500/40 px-3 py-1.5 text-sm font-bold text-red-400 hover:border-red-400"
                      onClick={() => {
                        update((draft) => {
                          removeAddress(draft, account.id, a.id);
                          return draft;
                        });
                        toast("Endereço removido");
                      }}
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {editingAddress && (
          <AddressForm
            key={editingAddress === "novo" ? "novo" : editingAddress.id}
            initial={editingAddress === "novo" ? null : editingAddress}
            onCancel={() => setEditingAddress(null)}
            onSave={(address) => {
              update((draft) => {
                saveAddress(draft, account.id, address);
                return draft;
              });
              setEditingAddress(null);
              toast("Endereço salvo na conta");
            }}
          />
        )}
      </div>

      <div className="mt-6">
        <h3 className="flex items-center gap-2 text-lg font-extrabold">
          <IconHeart className="text-red-400" filled /> Favoritos
        </h3>
        {favorites.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="Nenhum favorito ainda"
              hint="Toque no coração de um item do cardápio para guardar aqui."
            />
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {favorites.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                favorite
                onToggleFavorite={() => onToggleFavorite(p)}
                onOpen={() => onOpenProduct(p)}
                onQuickAdd={() => onQuickAdd(p)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function AddressForm({
  initial,
  onCancel,
  onSave,
}: {
  initial: SavedAddress | null;
  onCancel: () => void;
  onSave: (address: Omit<SavedAddress, "id"> & { id?: string }) => void;
}) {
  const { state } = useStore();
  const zones = state.zones.filter((z) => z.active);
  const [form, setForm] = useState({
    label: initial?.label ?? "Casa",
    street: initial?.street ?? "",
    number: initial?.number ?? "",
    district: initial?.district ?? "",
    complement: initial?.complement ?? "",
    reference: initial?.reference ?? "",
    zoneId: initial?.zoneId ?? zones[0]?.id ?? "",
    isDefault: initial?.isDefault ?? false,
  });
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mt-4 space-y-3 rounded-2xl border border-brasa/40 bg-coal p-4">
      <h4 className="font-extrabold">{initial ? "Editar endereço" : "Novo endereço"}</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Apelido">
          <input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Casa, Trabalho…" className={inputCls} />
        </Field>
        <Field label="Zona de entrega">
          <select value={form.zoneId} onChange={(e) => setForm({ ...form, zoneId: e.target.value })} className={inputCls}>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} — {money(z.fee)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
        <Field label="Rua / avenida">
          <input value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} placeholder="Ex.: Rua Exemplo" className={inputCls} autoComplete="street-address" />
        </Field>
        <Field label="Número">
          <input value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} placeholder="123" className={inputCls} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Bairro">
          <input value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} placeholder="Ex.: Centro" className={inputCls} />
        </Field>
        <Field label="Complemento (opcional)">
          <input value={form.complement} onChange={(e) => setForm({ ...form, complement: e.target.value })} placeholder="Apto, casa, bloco…" className={inputCls} />
        </Field>
      </div>
      <Field label="Ponto de referência (opcional)">
        <input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="Ex.: portão laranja" className={inputCls} />
      </Field>
      <label className="flex cursor-pointer items-center gap-2.5 font-semibold">
        <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} className="h-5 w-5 accent-[#ff7a1a]" />
        Usar como endereço padrão
      </label>
      {error && (
        <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          className={btnPrimary}
          onClick={() => {
            if (form.street.trim().length < 3 || !form.number.trim() || form.district.trim().length < 2)
              return setError("Informe rua, número e bairro.");
            onSave({
              id: initial?.id,
              label: form.label.trim() || "Casa",
              street: form.street.trim(),
              number: form.number.trim(),
              district: form.district.trim(),
              complement: form.complement.trim() || undefined,
              reference: form.reference.trim() || undefined,
              zoneId: form.zoneId || undefined,
              isDefault: form.isDefault,
            });
          }}
        >
          Salvar endereço
        </button>
        <button className={btnGhost} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
