"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import {
  accountCompleteness,
  canResendConfirmation,
  completeRegistration,
  createConfirmationChallenge,
  defaultAddress,
  digits,
  formatCep,
  formatPhone,
  isValidEmail,
  isValidPhone,
  verifyConfirmationCode,
  type ConfirmationChallenge,
  type RegistrationErrors,
} from "@/lib/account";
import type { CustomerAccount, VerificationChannel } from "@/lib/types";
import { btnGhost, btnPrimary, inputCls } from "../ui";
import { Avatar } from "./shared";

/**
 * Tela "Complete seu cadastro" do detector de conta.
 *
 * Aparece para todo usuário novo/incompleto (Google, demo ou cadastro
 * manual): nome, e-mail, telefone, endereço com CEP (ViaCEP) e
 * confirmação obrigatória de e-mail OU telefone. Quem veio do Google já
 * chega com nome/e-mail/foto preenchidos e, com email_verified, o canal
 * já confirmado.
 *
 * Confirmação por código: a demo não tem provedor de e-mail/SMS, então o
 * código aparece na própria tela, rotulado como demonstração. Em produção
 * o código é gerado/conferido no servidor e chega por e-mail ou WhatsApp.
 */
export default function RegistrationSheet({
  account,
  toast,
  fromCheckout,
  onClose,
  onComplete,
}: {
  account: CustomerAccount;
  toast: (msg: string) => void;
  /** Veio do checkout: concluir volta para finalizar o pedido. */
  fromCheckout?: boolean;
  /** "Continuar depois": navega, mas o checkout exige o cadastro. */
  onClose: () => void;
  onComplete: () => void;
}) {
  const { state, update } = useStore();
  const zones = state.zones.filter((z) => z.active);
  const existing = defaultAddress(account);
  const googleEmail = account.provider === "google" && Boolean(account.email);

  const [form, setForm] = useState({
    name: account.name.replace(/ \(demo\)/i, ""),
    email: account.email,
    phone: formatPhone(account.phone),
    cep: formatCep(existing?.cep ?? ""),
    street: existing?.street ?? "",
    number: existing?.number ?? "",
    complement: existing?.complement ?? "",
    district: existing?.district ?? "",
    city: existing?.city ?? "",
    uf: existing?.uf ?? "",
    reference: existing?.reference ?? "",
    zoneId: existing?.zoneId ?? zones[0]?.id ?? "",
  });
  const [terms, setTerms] = useState(Boolean(account.termsAcceptedAt));
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [cepStatus, setCepStatus] = useState<
    "idle" | "buscando" | "ok" | "invalido" | "offline"
  >("idle");
  const lastCepSearched = useRef("");

  // Canal confirmado: vale enquanto o destino não mudar.
  const [verified, setVerified] = useState<{
    channel: VerificationChannel;
    destination: string;
    via: "google" | "codigo" | "demo";
  } | null>(() => {
    if (account.emailVerified && isValidEmail(account.email))
      return {
        channel: "email",
        destination: account.email.toLowerCase(),
        via: account.emailVerifiedVia ?? "codigo",
      };
    if (account.phoneVerified && isValidPhone(account.phone))
      return { channel: "telefone", destination: digits(account.phone), via: "codigo" };
    return null;
  });
  const [channel, setChannel] = useState<VerificationChannel>(
    account.email ? "email" : "telefone",
  );
  const [challenge, setChallenge] = useState<ConfirmationChallenge | null>(null);
  const [typedCode, setTypedCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const missing = useMemo(() => accountCompleteness(account).missing, [account]);
  const emailVerifiedNow =
    verified?.channel === "email" &&
    verified.destination === form.email.trim().toLowerCase();
  const phoneVerifiedNow =
    verified?.channel === "telefone" && verified.destination === digits(form.phone);
  const hasConfirmedChannel = emailVerifiedNow || phoneVerifiedNow;

  const set = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function lookupCep(rawCep: string) {
    const cep = digits(rawCep);
    if (cep.length !== 8 || cep === lastCepSearched.current) return;
    lastCepSearched.current = cep;
    setCepStatus("buscando");
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      if (!res.ok) throw new Error("viacep");
      const data = (await res.json()) as {
        erro?: boolean | string;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (data.erro) {
        setCepStatus("invalido");
        return;
      }
      setForm((f) => ({
        ...f,
        street: data.logradouro || f.street,
        district: data.bairro || f.district,
        city: data.localidade || f.city,
        uf: data.uf || f.uf,
      }));
      // Zona provável pelo bairro (o cliente pode trocar no seletor).
      const district = (data.bairro ?? "").toLowerCase();
      const guessed = zones.find((z) =>
        district.includes("centro")
          ? /centro/i.test(z.name)
          : /jardim|norte/i.test(district)
            ? /norte/i.test(z.name)
            : false,
      );
      if (guessed) setForm((f) => ({ ...f, zoneId: guessed.id }));
      setCepStatus("ok");
    } catch {
      // Offline/sem ViaCEP: não trava — o cliente preenche na mão.
      setCepStatus("offline");
    }
  }

  const destinationOf = (ch: VerificationChannel) =>
    ch === "email" ? form.email.trim().toLowerCase() : digits(form.phone);
  const destinationValid = (ch: VerificationChannel) =>
    ch === "email" ? isValidEmail(form.email) : isValidPhone(form.phone);

  function sendCode() {
    if (!destinationValid(channel)) {
      setCodeError(
        channel === "email"
          ? "Informe um e-mail válido para receber o código."
          : "Informe um telefone/WhatsApp válido com DDD para receber o código.",
      );
      return;
    }
    setChallenge(createConfirmationChallenge(channel, destinationOf(channel)));
    setTypedCode("");
    setCodeError(null);
    setErrors((e) => ({ ...e, confirmation: undefined }));
  }

  function confirmCode() {
    if (!challenge) return;
    const result = verifyConfirmationCode(challenge, typedCode);
    setChallenge(result.challenge);
    if (!result.ok) {
      setCodeError(result.error ?? "Código incorreto.");
      return;
    }
    setVerified({
      channel: challenge.channel,
      destination: challenge.destination,
      via: "codigo",
    });
    setCodeError(null);
    toast(
      challenge.channel === "email" ? "E-mail confirmado!" : "Telefone confirmado!",
    );
  }

  function submit() {
    let result: RegistrationErrors | null = null;
    update((draft) => {
      result = completeRegistration(draft, account.id, {
        name: form.name,
        email: form.email,
        phone: form.phone,
        cep: form.cep,
        street: form.street,
        number: form.number,
        complement: form.complement,
        district: form.district,
        city: form.city,
        uf: form.uf,
        reference: form.reference,
        zoneId: form.zoneId || undefined,
        termsAccepted: terms,
        emailVerified: emailVerifiedNow,
        emailVerifiedVia: emailVerifiedNow
          ? verified?.via === "google"
            ? "google"
            : verified?.via === "demo"
              ? "demo"
              : "codigo"
          : undefined,
        phoneVerified: phoneVerifiedNow,
      });
      return draft;
    });
    if (result && Object.keys(result).length > 0) {
      setErrors(result);
      toast("Confira os campos destacados para concluir o cadastro");
      return;
    }
    toast(
      `Cadastro completo! Bem-vindo(a), ${form.name.trim().split(" ")[0]}.`,
    );
    onComplete();
  }

  const fieldError = (key: keyof RegistrationErrors) =>
    errors[key] ? (
      <p role="alert" className="mt-1 text-sm font-semibold text-red-300">
        {errors[key]}
      </p>
    ) : null;

  const resendIn = challenge
    ? Math.max(0, Math.ceil((challenge.resendAvailableAt - nowTick) / 1000))
    : 0;

  return (
    <div
      className="fixed inset-0 z-[85] overflow-y-auto bg-coal/95 backdrop-blur sm:flex sm:items-start sm:justify-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Complete seu cadastro"
    >
      <div className="mx-auto min-h-full w-full max-w-2xl bg-panel p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:min-h-0 sm:rounded-3xl sm:border sm:border-cream/15 sm:p-7">
        <div className="flex items-start gap-4">
          <Avatar account={account} size="h-14 w-14 text-lg" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold tracking-[0.22em] text-brasa">
              NOVO POR AQUI?
            </p>
            <h2 className="mt-0.5 text-2xl font-black leading-tight">
              Complete seu cadastro
            </h2>
            <p className="mt-1 text-sm text-sand">
              {googleEmail
                ? "Você entrou com o Google — já preenchemos o que deu. Falta só confirmar seus dados para pedir sem redigitar nada."
                : "Falta pouco: confirme seus dados uma vez e os próximos pedidos saem em 1 toque."}
              {missing.length > 0 && (
                <>
                  {" "}
                  Falta:{" "}
                  {missing
                    .map(
                      (m) =>
                        ({
                          nome: "nome",
                          telefone: "telefone",
                          endereco: "endereço",
                          confirmacao: "confirmação de e-mail ou telefone",
                          termos: "aceite dos termos",
                        })[m],
                    )
                    .join(", ")}
                  .
                </>
              )}
            </p>
          </div>
        </div>

        <form
          className="mt-6 space-y-5"
          autoComplete="on"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <fieldset className="space-y-3">
            <legend className="mb-1 font-extrabold">Seus dados</legend>
            <div>
              <label htmlFor="cad-nome" className="mb-1.5 block text-sm font-semibold text-sand">
                Nome completo
              </label>
              <input
                id="cad-nome"
                name="name"
                autoComplete="name"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="Ex.: Maria Silva"
                className={inputCls}
              />
              {fieldError("name")}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cad-email" className="mb-1.5 block text-sm font-semibold text-sand">
                  E-mail
                </label>
                <input
                  id="cad-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={form.email}
                  disabled={googleEmail}
                  onChange={(e) => set("email", e.target.value)}
                  placeholder="voce@exemplo.com"
                  className={`${inputCls} disabled:opacity-60`}
                />
                {emailVerifiedNow && (
                  <p className="mt-1.5 inline-flex rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-extrabold text-emerald-300">
                    ✓ {verified?.via === "google" ? "E-mail confirmado pelo Google" : "E-mail confirmado"}
                  </p>
                )}
                {fieldError("email")}
              </div>
              <div>
                <label htmlFor="cad-tel" className="mb-1.5 block text-sm font-semibold text-sand">
                  Telefone / WhatsApp
                </label>
                <input
                  id="cad-tel"
                  name="tel"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => set("phone", formatPhone(e.target.value))}
                  placeholder="(44) 99999-9999"
                  className={inputCls}
                />
                {phoneVerifiedNow && (
                  <p className="mt-1.5 inline-flex rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-extrabold text-emerald-300">
                    ✓ Telefone confirmado
                  </p>
                )}
                {fieldError("phone")}
              </div>
            </div>
          </fieldset>

          {!hasConfirmedChannel && (
            <fieldset className="rounded-2xl border border-brasa/40 bg-brasa/5 p-4">
              <legend className="px-1 font-extrabold">
                Confirme um canal (obrigatório)
              </legend>
              <p className="text-sm text-sand">
                Para proteger sua conta e avisar sobre o pedido, confirme o
                e-mail <strong>ou</strong> o telefone com um código de 6 dígitos.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Canal de confirmação">
                {(
                  [
                    ["email", "Confirmar e-mail"],
                    ["telefone", "Confirmar telefone"],
                  ] as [VerificationChannel, string][]
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={channel === value}
                    onClick={() => {
                      setChannel(value);
                      setChallenge(null);
                      setCodeError(null);
                    }}
                    className={`rounded-xl border px-3 py-3 font-extrabold transition ${
                      channel === value
                        ? "border-brasa bg-brasa text-[#1c1005]"
                        : "border-cream/15 text-sand hover:border-brasa"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {!challenge ? (
                <button type="button" className={`${btnPrimary} mt-3 w-full sm:w-auto`} onClick={sendCode}>
                  Enviar código para{" "}
                  {channel === "email"
                    ? form.email.trim() || "meu e-mail"
                    : form.phone || "meu telefone"}
                </button>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="rounded-xl border border-dashed border-brasa2/60 bg-coal px-4 py-3 text-sm text-brasa2">
                    <strong>Demonstração:</strong> como esta loja ainda não tem
                    provedor de {channel === "email" ? "e-mail" : "WhatsApp/SMS"},
                    o código aparece aqui mesmo:{" "}
                    <strong className="text-lg tracking-[0.3em] text-cream">
                      {challenge.code}
                    </strong>
                    . Em produção ele chega no seu{" "}
                    {channel === "email" ? "e-mail" : "WhatsApp"} e nunca aparece
                    na tela.
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={typedCode}
                      onChange={(e) => setTypedCode(digits(e.target.value).slice(0, 6))}
                      placeholder="Código de 6 dígitos"
                      aria-label="Código de confirmação"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      className={`${inputCls} text-center text-lg font-extrabold tracking-[0.35em] sm:max-w-56`}
                    />
                    <button type="button" className={btnPrimary} onClick={confirmCode}>
                      Confirmar código
                    </button>
                    <button
                      type="button"
                      className={btnGhost}
                      disabled={!canResendConfirmation(challenge, nowTick)}
                      onClick={sendCode}
                    >
                      {resendIn > 0 ? `Reenviar em ${resendIn}s` : "Reenviar código"}
                    </button>
                  </div>
                  <p className="text-xs text-sand">
                    O código vale por 5 minutos e aceita até 5 tentativas.
                  </p>
                </div>
              )}
              {codeError && (
                <p role="alert" className="mt-2 text-sm font-semibold text-red-300">
                  {codeError}
                </p>
              )}
              {fieldError("confirmation")}
            </fieldset>
          )}

          <fieldset className="space-y-3">
            <legend className="mb-1 font-extrabold">Endereço de entrega</legend>
            <div className="grid gap-3 sm:grid-cols-[170px_1fr]">
              <div>
                <label htmlFor="cad-cep" className="mb-1.5 block text-sm font-semibold text-sand">
                  CEP
                </label>
                <input
                  id="cad-cep"
                  name="postal-code"
                  autoComplete="postal-code"
                  inputMode="numeric"
                  value={form.cep}
                  onChange={(e) => {
                    const masked = formatCep(e.target.value);
                    set("cep", masked);
                    if (digits(masked).length === 8) void lookupCep(masked);
                  }}
                  onBlur={(e) => void lookupCep(e.target.value)}
                  placeholder="87485-000"
                  className={inputCls}
                />
                {cepStatus === "buscando" && (
                  <p className="mt-1 text-sm text-sand">Buscando endereço pelo CEP…</p>
                )}
                {cepStatus === "ok" && (
                  <p className="mt-1 text-sm font-semibold text-emerald-300">
                    Dados do CEP preenchidos — confira rua, número e bairro.
                  </p>
                )}
                {cepStatus === "invalido" && (
                  <p role="alert" className="mt-1 text-sm font-semibold text-red-300">
                    CEP não encontrado. Confira os dígitos ou preencha na mão.
                  </p>
                )}
                {cepStatus === "offline" && (
                  <p className="mt-1 text-sm text-sand">
                    Não consegui buscar o CEP agora — preencha o endereço na mão,
                    sem problema.
                  </p>
                )}
                {fieldError("cep")}
              </div>
              <div>
                <label htmlFor="cad-zona" className="mb-1.5 block text-sm font-semibold text-sand">
                  Zona de entrega
                </label>
                <select
                  id="cad-zona"
                  value={form.zoneId}
                  onChange={(e) => set("zoneId", e.target.value)}
                  className={inputCls}
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
              <div>
                <label htmlFor="cad-rua" className="mb-1.5 block text-sm font-semibold text-sand">
                  Rua / avenida
                </label>
                <input
                  id="cad-rua"
                  name="street-address"
                  autoComplete="street-address"
                  value={form.street}
                  onChange={(e) => set("street", e.target.value)}
                  placeholder="Ex.: Rua Exemplo"
                  className={inputCls}
                />
                {fieldError("street")}
              </div>
              <div>
                <label htmlFor="cad-numero" className="mb-1.5 block text-sm font-semibold text-sand">
                  Número
                </label>
                <input
                  id="cad-numero"
                  name="address-number"
                  autoComplete="off"
                  inputMode="numeric"
                  value={form.number}
                  onChange={(e) => set("number", e.target.value)}
                  placeholder="123"
                  className={inputCls}
                />
                {fieldError("number")}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cad-bairro" className="mb-1.5 block text-sm font-semibold text-sand">
                  Bairro
                </label>
                <input
                  id="cad-bairro"
                  name="address-level3"
                  autoComplete="address-level3"
                  value={form.district}
                  onChange={(e) => set("district", e.target.value)}
                  placeholder="Ex.: Centro"
                  className={inputCls}
                />
                {fieldError("district")}
              </div>
              <div>
                <label htmlFor="cad-complemento" className="mb-1.5 block text-sm font-semibold text-sand">
                  Complemento (opcional)
                </label>
                <input
                  id="cad-complemento"
                  name="address-line2"
                  autoComplete="address-line2"
                  value={form.complement}
                  onChange={(e) => set("complement", e.target.value)}
                  placeholder="Apto, casa, bloco…"
                  className={inputCls}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
              <div>
                <label htmlFor="cad-cidade" className="mb-1.5 block text-sm font-semibold text-sand">
                  Cidade
                </label>
                <input
                  id="cad-cidade"
                  name="address-level2"
                  autoComplete="address-level2"
                  value={form.city}
                  onChange={(e) => set("city", e.target.value)}
                  placeholder="Ex.: Douradina"
                  className={inputCls}
                />
                {fieldError("city")}
              </div>
              <div>
                <label htmlFor="cad-uf" className="mb-1.5 block text-sm font-semibold text-sand">
                  UF
                </label>
                <input
                  id="cad-uf"
                  name="address-level1"
                  autoComplete="address-level1"
                  value={form.uf}
                  onChange={(e) =>
                    set("uf", e.target.value.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase())
                  }
                  placeholder="PR"
                  className={inputCls}
                />
                {fieldError("uf")}
              </div>
            </div>
            <div>
              <label htmlFor="cad-ref" className="mb-1.5 block text-sm font-semibold text-sand">
                Ponto de referência (opcional)
              </label>
              <input
                id="cad-ref"
                name="reference"
                autoComplete="off"
                value={form.reference}
                onChange={(e) => set("reference", e.target.value)}
                placeholder="Ex.: portão laranja, perto da praça"
                className={inputCls}
              />
            </div>
          </fieldset>

          <div>
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-cream/10 bg-coal px-4 py-3 font-semibold">
              <input
                type="checkbox"
                checked={terms}
                onChange={(e) => {
                  setTerms(e.target.checked);
                  setErrors((err) => ({ ...err, terms: undefined }));
                }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#ff7a1a]"
              />
              <span className="text-sm">
                Aceito os termos de uso e a política de privacidade (LGPD) e
                autorizo a loja a usar meus dados para entregar pedidos e
                avisar sobre o status pelo telefone/e-mail.
              </span>
            </label>
            {fieldError("terms")}
          </div>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <button type="submit" className={`${btnPrimary} flex-1 py-3.5 text-base`}>
              {fromCheckout ? "Concluir cadastro e voltar ao pedido" : "Concluir cadastro"}
            </button>
            <button type="button" className={btnGhost} onClick={onClose}>
              {fromCheckout ? "Voltar ao pedido" : "Continuar depois"}
            </button>
          </div>
          <p className="text-xs text-sand">
            {fromCheckout
              ? "Para finalizar o pedido com a conta, o cadastro precisa estar completo. Como visitante, você também pode pedir sem conta."
              : "Você pode continuar navegando sem concluir, mas para finalizar um pedido com a conta o cadastro precisa estar completo."}
          </p>
        </form>
      </div>
    </div>
  );
}
