import type {
  AccountProvider,
  AppState,
  CustomerAccount,
  Order,
  SavedAddress,
} from "./types";
import { uid } from "./types";

export const digits = (v: string) => v.replace(/\D/g, "");

export function currentAccount(state: AppState): CustomerAccount | null {
  if (!state.sessionCustomerId) return null;
  return state.accounts.find((a) => a.id === state.sessionCustomerId) ?? null;
}

/** Saldo de fidelidade da conta (mesma regra do checkout: cashback ou pontos). */
export function loyaltyBalanceFor(state: AppState, phone: string): number {
  const cfg = state.settings.loyalty;
  if (!cfg.enabled) return 0;
  const account = state.loyalty.find((a) => a.phone === digits(phone));
  if (!account) return 0;
  return cfg.mode === "cashback"
    ? account.balance
    : Math.round(account.points * cfg.pointValue * 100) / 100;
}

/** Pedidos da conta: ligados pelo customerId ou pelo telefone da conta. */
export function accountOrders(state: AppState, account: CustomerAccount): Order[] {
  const phone = digits(account.phone);
  return state.orders.filter(
    (o) =>
      o.customerId === account.id ||
      (phone.length >= 10 && digits(o.phone) === phone),
  );
}

export interface NewAccountInput {
  name: string;
  email: string;
  phone: string;
  provider: AccountProvider;
  photo?: string;
  googleSub?: string;
  demo?: boolean;
}

/**
 * Cria ou reaproveita a conta (mesmo Google sub, e-mail ou telefone) e
 * já deixa a sessão logada. Muta o draft — usar dentro de `update`.
 */
export function upsertAccountAndLogin(
  draft: AppState,
  input: NewAccountInput,
): CustomerAccount {
  const email = input.email.trim().toLowerCase();
  const phone = digits(input.phone);
  let account = draft.accounts.find(
    (a) =>
      (input.googleSub && a.googleSub === input.googleSub) ||
      (email && a.email.toLowerCase() === email) ||
      (phone.length >= 10 && digits(a.phone) === phone && a.provider !== "google-demo"),
  );
  if (!account) {
    account = {
      id: uid(),
      name: input.name.trim(),
      email,
      phone,
      photo: input.photo,
      provider: input.provider,
      googleSub: input.googleSub,
      addresses: [],
      favoriteProductIds: [],
      createdAt: new Date().toISOString(),
      demo: input.demo,
    };
    draft.accounts.push(account);
  } else {
    if (input.name.trim()) account.name = input.name.trim();
    if (email && !account.email) account.email = email;
    if (phone.length >= 10 && !account.phone) account.phone = phone;
    if (input.photo) account.photo = input.photo;
    if (input.googleSub) account.googleSub = input.googleSub;
    if (input.provider === "google") account.provider = "google";
  }
  draft.sessionCustomerId = account.id;
  return account;
}

export function loginAs(draft: AppState, accountId: string): CustomerAccount | null {
  const account = draft.accounts.find((a) => a.id === accountId) ?? null;
  draft.sessionCustomerId = account ? account.id : null;
  return account;
}

export function logout(draft: AppState) {
  draft.sessionCustomerId = null;
}

export function toggleFavorite(
  draft: AppState,
  accountId: string,
  productId: string,
): boolean {
  const account = draft.accounts.find((a) => a.id === accountId);
  if (!account) return false;
  const idx = account.favoriteProductIds.indexOf(productId);
  if (idx >= 0) {
    account.favoriteProductIds.splice(idx, 1);
    return false;
  }
  account.favoriteProductIds.push(productId);
  return true;
}

/** Salva endereço na conta (novo ou edição), respeitando o padrão único. Muta o draft. */
export function saveAddress(
  draft: AppState,
  accountId: string,
  address: Omit<SavedAddress, "id"> & { id?: string },
): SavedAddress | null {
  const account = draft.accounts.find((a) => a.id === accountId);
  if (!account) return null;
  let saved: SavedAddress;
  if (address.id) {
    const existing = account.addresses.find((a) => a.id === address.id);
    if (!existing) return null;
    Object.assign(existing, address);
    saved = existing;
  } else {
    saved = { ...address, id: uid() };
    account.addresses.push(saved);
  }
  if (saved.isDefault || account.addresses.length === 1) {
    saved.isDefault = true;
    for (const a of account.addresses) if (a.id !== saved.id) a.isDefault = false;
  }
  return saved;
}

export function removeAddress(draft: AppState, accountId: string, addressId: string) {
  const account = draft.accounts.find((a) => a.id === accountId);
  if (!account) return;
  const wasDefault = account.addresses.find((a) => a.id === addressId)?.isDefault;
  account.addresses = account.addresses.filter((a) => a.id !== addressId);
  if (wasDefault && account.addresses.length > 0) account.addresses[0].isDefault = true;
}

export function defaultAddress(account: CustomerAccount | null): SavedAddress | null {
  if (!account || account.addresses.length === 0) return null;
  return account.addresses.find((a) => a.isDefault) ?? account.addresses[0];
}

export function validateNewAccount(input: {
  name: string;
  email: string;
  phone: string;
}): string | null {
  if (input.name.trim().length < 2) return "Informe seu nome.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))
    return "Informe um e-mail válido.";
  if (digits(input.phone).length < 10)
    return "Informe um telefone/WhatsApp válido com DDD.";
  return null;
}
