import type {
  AccountProvider,
  AppState,
  CustomerAccount,
  Order,
  SavedAddress,
  VerificationChannel,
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
  /** email_verified do ID token do Google. */
  emailVerified?: boolean;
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
      emailVerified: input.emailVerified === true,
      emailVerifiedVia: input.emailVerified
        ? input.provider === "google"
          ? "google"
          : "codigo"
        : undefined,
      phoneVerified: false,
    };
    draft.accounts.push(account);
  } else {
    if (input.name.trim()) account.name = input.name.trim();
    if (email && !account.email) account.email = email;
    if (phone.length >= 10 && !account.phone) account.phone = phone;
    if (input.photo) account.photo = input.photo;
    if (input.googleSub) account.googleSub = input.googleSub;
    if (input.provider === "google") account.provider = "google";
    // Login Google com e-mail verificado confirma o canal na conta existente.
    if (input.emailVerified && email && account.email.toLowerCase() === email) {
      account.emailVerified = true;
      account.emailVerifiedVia = "google";
    }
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

/* ------------------------------------------------------------------ */
/* Detector de conta completa + cadastro de novo usuário               */
/* ------------------------------------------------------------------ */

export const isValidEmail = (email: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

/** Telefone BR com DDD: 10 (fixo) ou 11 (celular) dígitos. */
export const isValidPhone = (phone: string) => {
  const d = digits(phone);
  return d.length >= 10 && d.length <= 11 && !/^0+$/.test(d);
};

export function formatPhone(phone: string): string {
  const d = digits(phone).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function formatCep(cep: string): string {
  const d = digits(cep).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Endereço salvo completo o bastante para entregar (legado sem CEP/cidade conta). */
export function isAddressComplete(a: SavedAddress | null | undefined): boolean {
  return Boolean(
    a &&
      a.street.trim().length >= 3 &&
      a.number.trim().length >= 1 &&
      a.district.trim().length >= 2,
  );
}

export type MissingRegistrationItem =
  | "nome"
  | "telefone"
  | "endereco"
  | "confirmacao"
  | "termos";

export interface AccountCompleteness {
  complete: boolean;
  missing: MissingRegistrationItem[];
  hasConfirmedChannel: boolean;
}

/**
 * Detector: conta completa = nome + telefone válido + pelo menos um
 * endereço salvo completo + um canal confirmado (e-mail OU telefone)
 * + aceite de termos. Quem não está completa cai na tela de cadastro.
 */
export function accountCompleteness(
  account: CustomerAccount | null | undefined,
): AccountCompleteness {
  if (!account)
    return {
      complete: false,
      missing: ["nome", "telefone", "endereco", "confirmacao", "termos"],
      hasConfirmedChannel: false,
    };
  const hasConfirmedChannel = Boolean(
    (account.emailVerified && isValidEmail(account.email)) ||
      (account.phoneVerified && isValidPhone(account.phone)),
  );
  const missing: MissingRegistrationItem[] = [];
  if (account.name.trim().length < 2) missing.push("nome");
  if (!isValidPhone(account.phone)) missing.push("telefone");
  if (!account.addresses.some(isAddressComplete)) missing.push("endereco");
  if (!hasConfirmedChannel) missing.push("confirmacao");
  if (!account.termsAcceptedAt) missing.push("termos");
  return { complete: missing.length === 0, missing, hasConfirmedChannel };
}

export const isAccountComplete = (
  account: CustomerAccount | null | undefined,
): boolean => accountCompleteness(account).complete;

/* ---------------- Confirmação por código (e-mail ou telefone) ---------------- */

export interface ConfirmationChallenge {
  channel: VerificationChannel;
  /** E-mail ou telefone (só dígitos) que está sendo confirmado. */
  destination: string;
  code: string;
  expiresAt: number; // epoch ms
  attempts: number;
  maxAttempts: number;
  /** A partir de quando pode reenviar (epoch ms). */
  resendAvailableAt: number;
}

export const CONFIRMATION_TTL_MS = 5 * 60 * 1000;
export const CONFIRMATION_RESEND_MS = 30 * 1000;
export const CONFIRMATION_MAX_ATTEMPTS = 5;

/**
 * Cria o desafio de confirmação. Na demo não há provedor de e-mail/SMS:
 * o código é exibido na tela, rotulado como demonstração. Em produção o
 * código nasce e é conferido no servidor (hash + expiração), enviado por
 * e-mail transacional ou WhatsApp/SMS.
 */
export function createConfirmationChallenge(
  channel: VerificationChannel,
  destination: string,
  now = Date.now(),
  code?: string,
): ConfirmationChallenge {
  return {
    channel,
    destination:
      channel === "telefone" ? digits(destination) : destination.trim().toLowerCase(),
    code: code ?? String(Math.floor(100000 + Math.random() * 900000)),
    expiresAt: now + CONFIRMATION_TTL_MS,
    attempts: 0,
    maxAttempts: CONFIRMATION_MAX_ATTEMPTS,
    resendAvailableAt: now + CONFIRMATION_RESEND_MS,
  };
}

export interface ConfirmationResult {
  ok: boolean;
  error?: string;
  /** Desafio atualizado (tentativas consumidas); null quando confirmado/esgotado. */
  challenge: ConfirmationChallenge | null;
}

export function verifyConfirmationCode(
  challenge: ConfirmationChallenge,
  typedCode: string,
  now = Date.now(),
): ConfirmationResult {
  if (now > challenge.expiresAt)
    return {
      ok: false,
      error: "Esse código expirou. Peça um novo código.",
      challenge: null,
    };
  if (challenge.attempts >= challenge.maxAttempts)
    return {
      ok: false,
      error: "Muitas tentativas com código errado. Peça um novo código.",
      challenge: null,
    };
  const next = { ...challenge, attempts: challenge.attempts + 1 };
  if (digits(typedCode) !== challenge.code) {
    const left = challenge.maxAttempts - next.attempts;
    return {
      ok: false,
      error:
        left > 0
          ? `Código incorreto. Restam ${left} tentativa(s).`
          : "Código incorreto. Peça um novo código.",
      challenge: left > 0 ? next : null,
    };
  }
  return { ok: true, challenge: null };
}

export const canResendConfirmation = (
  challenge: ConfirmationChallenge | null,
  now = Date.now(),
): boolean => !challenge || now >= challenge.resendAvailableAt;

/* ---------------- Cadastro completo ---------------- */

export interface RegistrationInput {
  name: string;
  email: string;
  phone: string;
  cep: string;
  street: string;
  number: string;
  complement?: string;
  district: string;
  city: string;
  uf: string;
  reference?: string;
  zoneId?: string;
  addressLabel?: string;
  termsAccepted: boolean;
  emailVerified: boolean;
  emailVerifiedVia?: "google" | "codigo" | "demo";
  phoneVerified: boolean;
}

export type RegistrationErrors = Partial<
  Record<
    | "name"
    | "email"
    | "phone"
    | "cep"
    | "street"
    | "number"
    | "district"
    | "city"
    | "uf"
    | "terms"
    | "confirmation",
    string
  >
>;

/** Validação campo a campo do cadastro (pt-BR, para mostrar sob cada campo). */
export function validateRegistration(input: RegistrationInput): RegistrationErrors {
  const errors: RegistrationErrors = {};
  if (input.name.trim().split(/\s+/).filter(Boolean).length < 2)
    errors.name = "Informe seu nome completo (nome e sobrenome).";
  if (!isValidEmail(input.email)) errors.email = "Informe um e-mail válido.";
  if (!isValidPhone(input.phone))
    errors.phone = "Informe um telefone/WhatsApp válido com DDD.";
  if (digits(input.cep).length !== 8) errors.cep = "Informe o CEP com 8 dígitos.";
  if (input.street.trim().length < 3) errors.street = "Informe a rua/avenida.";
  if (!input.number.trim()) errors.number = "Informe o número.";
  if (input.district.trim().length < 2) errors.district = "Informe o bairro.";
  if (input.city.trim().length < 2) errors.city = "Informe a cidade.";
  if (!/^[A-Za-z]{2}$/.test(input.uf.trim())) errors.uf = "UF com 2 letras.";
  if (!input.termsAccepted)
    errors.terms = "É preciso aceitar os termos e a política de privacidade.";
  if (!input.emailVerified && !input.phoneVerified)
    errors.confirmation =
      "Confirme seu e-mail ou seu telefone com o código para concluir.";
  return errors;
}

/**
 * Grava o cadastro completo na conta: dados pessoais, canal confirmado,
 * aceite de termos e endereço como padrão (aparece direto no checkout).
 * Retorna os erros de validação, ou null quando concluiu. Muta o draft.
 */
export function completeRegistration(
  draft: AppState,
  accountId: string,
  input: RegistrationInput,
): RegistrationErrors | null {
  const errors = validateRegistration(input);
  if (Object.keys(errors).length > 0) return errors;
  const account = draft.accounts.find((a) => a.id === accountId);
  if (!account) return { confirmation: "Conta não encontrada. Entre de novo." };

  account.name = input.name.trim();
  account.email = input.email.trim().toLowerCase();
  account.phone = digits(input.phone);
  account.emailVerified = input.emailVerified;
  account.emailVerifiedVia = input.emailVerified
    ? input.emailVerifiedVia ?? "codigo"
    : undefined;
  account.phoneVerified = input.phoneVerified;
  account.termsAcceptedAt = account.termsAcceptedAt ?? new Date().toISOString();

  const existing = defaultAddress(account);
  saveAddress(draft, accountId, {
    id: existing?.id,
    label: input.addressLabel?.trim() || existing?.label || "Casa",
    cep: digits(input.cep),
    street: input.street.trim(),
    number: input.number.trim(),
    district: input.district.trim(),
    city: input.city.trim(),
    uf: input.uf.trim().toUpperCase(),
    complement: input.complement?.trim() || undefined,
    reference: input.reference?.trim() || undefined,
    zoneId: input.zoneId || existing?.zoneId,
    isDefault: true,
  });

  if (isAccountComplete(account))
    account.registrationCompletedAt =
      account.registrationCompletedAt ?? new Date().toISOString();
  return null;
}
