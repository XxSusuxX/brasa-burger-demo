"use client";

import React, { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { loginAs, upsertAccountAndLogin, validateNewAccount } from "@/lib/account";
import {
  isValidGoogleClientId,
  renderGoogleButton,
  resolveGoogleClientId,
  type GoogleProfile,
} from "@/lib/google-auth";
import { Field, Modal, btnGhost, btnPrimary, inputCls } from "../ui";
import { Avatar, GoogleG } from "./shared";

/**
 * Login em 1 toque.
 * - Com Client ID configurado: botão oficial do Google Identity Services.
 * - Sem Client ID (demo pública): seletor de conta DEMONSTRATIVO rotulado,
 *   com contas fictícias e criação de conta — nunca finge ser o Google.
 */
export default function LoginModal({
  onClose,
  toast,
  initialCreating = false,
}: {
  onClose: () => void;
  toast: (msg: string) => void;
  initialCreating?: boolean;
}) {
  const { state, update } = useStore();
  const clientId = resolveGoogleClientId(state.settings.googleClientId);
  const googleReal = isValidGoogleClientId(clientId);
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const [googleFailed, setGoogleFailed] = useState(false);
  const [creating, setCreating] = useState(initialCreating);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [error, setError] = useState<string | null>(null);

  const demoAccounts = state.accounts.filter((a) => a.demo);

  function finishLogin(name: string) {
    toast(`Bem-vindo(a), ${name.replace(/ \(demo\)/i, "")}!`);
    onClose();
  }

  function handleGoogleProfile(profile: GoogleProfile) {
    let accountName = profile.name;
    update((draft) => {
      const account = upsertAccountAndLogin(draft, {
        name: profile.name,
        email: profile.email,
        phone: "",
        photo: profile.picture,
        provider: "google",
        googleSub: profile.sub,
        emailVerified: profile.emailVerified,
      });
      accountName = account.name;
      return draft;
    });
    finishLogin(accountName);
  }

  useEffect(() => {
    if (!googleReal || !googleBtnRef.current) return;
    let cancelled = false;
    renderGoogleButton(
      clientId,
      googleBtnRef.current,
      (profile) => !cancelled && handleGoogleProfile(profile),
      () => !cancelled && setGoogleFailed(true),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleReal, clientId]);

  function loginDemo(accountId: string, name: string) {
    update((draft) => {
      loginAs(draft, accountId);
      return draft;
    });
    finishLogin(name);
  }

  function createAccount() {
    const problem = validateNewAccount(form);
    if (problem) return setError(problem);
    let accountName = form.name;
    update((draft) => {
      const account = upsertAccountAndLogin(draft, {
        name: form.name,
        email: form.email,
        phone: form.phone,
        provider: "cadastro",
      });
      accountName = account.name;
      return draft;
    });
    finishLogin(accountName);
  }

  return (
    <Modal title={creating ? "Criar sua conta" : "Entrar ou criar conta"} onClose={onClose}>
      <p className="-mt-2 text-sm text-sand">
        Com a conta, seu nome, telefone, endereços, favoritos e cashback ficam
        salvos — pedir de novo leva segundos, sem digitar tudo outra vez.
      </p>

      {googleReal ? (
        <div className="mt-5 space-y-3">
          <div ref={googleBtnRef} className="flex min-h-[44px] justify-center" />
          {googleFailed && (
            <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">
              Não consegui carregar o login do Google agora. Confira a conexão
              ou continue como visitante — dá para pedir sem conta.
            </p>
          )}
          <p className="text-center text-xs text-sand">
            Login real via Google Identity Services. Em produção, o token é
            validado no servidor antes de criar a sessão.
          </p>
        </div>
      ) : (
        <div className="mt-5">
          <p className="rounded-xl border border-dashed border-brasa2/50 bg-brasa/5 px-4 py-3 text-sm text-brasa2">
            <strong>Demonstração:</strong> esta loja ainda não tem o login do
            Google ativado, então o botão abaixo abre um seletor com contas
            fictícias — não é a tela real do Google. O lojista ativa o login
            real colando o Client ID em Configurações.
          </p>
          <div className="mt-4 space-y-2" role="list" aria-label="Contas de demonstração">
            {demoAccounts.map((account) => (
              <button
                key={account.id}
                onClick={() => loginDemo(account.id, account.name)}
                className="flex w-full items-center gap-3 rounded-2xl border border-cream/15 bg-coal px-4 py-3 text-left transition hover:border-brasa"
              >
                <Avatar account={account} />
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{account.name}</strong>
                  <span className="block truncate text-sm text-sand">{account.email}</span>
                </span>
                <GoogleG className="h-5 w-5 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="my-5 flex items-center gap-3 text-xs font-bold tracking-widest text-sand">
        <span className="h-px flex-1 bg-cream/15" /> OU <span className="h-px flex-1 bg-cream/15" />
      </div>

      {!creating ? (
        <div className="space-y-3">
          <button className={`${btnPrimary} w-full`} onClick={() => setCreating(true)}>
            Criar conta com e-mail
          </button>
          <p className="text-center text-xs text-sand">
            Novo por aqui? Ao entrar ou criar a conta, você completa o
            cadastro com telefone, endereço e confirmação de e-mail ou telefone.
          </p>
          <button className={`${btnGhost} w-full`} onClick={onClose}>
            Continuar como visitante
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="Seu nome">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Maria Silva" className={inputCls} autoComplete="name" />
          </Field>
          <Field label="E-mail">
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="voce@exemplo.com" className={inputCls} autoComplete="email" inputMode="email" />
          </Field>
          <Field label="Telefone / WhatsApp">
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="(44) 99999-9999" className={inputCls} autoComplete="tel" inputMode="tel" />
          </Field>
          {error && (
            <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3 pt-1">
            <button className={btnPrimary} onClick={createAccount}>
              Criar conta e entrar
            </button>
            <button className={btnGhost} onClick={() => setCreating(false)}>
              Voltar
            </button>
          </div>
          <p className="text-xs text-sand">
            Na demonstração, a conta fica salva só neste navegador. Em
            produção, cadastro e senha são gerenciados no servidor.
          </p>
        </div>
      )}
    </Modal>
  );
}

/**
 * Botão "Entrar com Google" reutilizável (home, conta e pedidos).
 * Com Client ID real, desenha o botão oficial do Google direto no lugar
 * (login em 1 toque, sem modal no meio); sem Client ID, abre o modal
 * com o seletor demonstrativo.
 */
export function GoogleLoginButton({
  onClick,
  className = "",
  label = "Entrar com Google",
}: {
  onClick: () => void;
  className?: string;
  label?: string;
}) {
  const { state, update } = useStore();
  const clientId = resolveGoogleClientId(state.settings.googleClientId);
  const googleReal = isValidGoogleClientId(clientId);
  const btnRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!googleReal || !btnRef.current) return;
    let cancelled = false;
    renderGoogleButton(
      clientId,
      btnRef.current,
      (profile) => {
        if (cancelled) return;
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
      },
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleReal, clientId]);

  if (googleReal && !failed) {
    return (
      <div className={className}>
        <div ref={btnRef} className="flex min-h-[44px] justify-center sm:justify-start" />
      </div>
    );
  }
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-3 rounded-full bg-cream px-6 py-3 font-extrabold text-[#1c1005] shadow-lg transition hover:bg-white ${className}`}
    >
      <GoogleG />
      {label}
    </button>
  );
}
