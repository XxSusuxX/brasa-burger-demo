"use client";

import React, { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import {
  consumeOAuthHash,
  ensureFreshSession,
  googleOAuthUrl,
  loadAdminSession,
  saveAdminSession,
  signInAdmin,
  signOutAdmin,
  signUpAdmin,
  type AdminSession,
} from "@/lib/supabase-auth";
import { syncAdminStateToSupabase } from "@/lib/supabase-write";
import { Field, btnGhost, btnPrimary, inputCls } from "./ui";

/**
 * Barra de conexão do painel com o Supabase.
 * Sem sessão admin: modo local (aviso claro, nada é gravado no banco).
 * Com sessão admin: botão grava categorias/produtos/estoque/cupons/
 * zonas/configurações no banco. Login por e-mail/senha ou Google do
 * Supabase Auth; sessão persistida no navegador.
 */
export default function AdminSyncBar({ toast }: { toast: (msg: string) => void }) {
  const { state } = useStore();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const fromOAuth = await consumeOAuthHash().catch(() => null);
      const current = fromOAuth ?? loadAdminSession();
      if (!current || cancelled) return;
      const fresh = await ensureFreshSession(current).catch(() => current);
      if (cancelled) return;
      saveAdminSession(fresh);
      setSession(fresh);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo deu errado. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  const login = (mode: "entrar" | "criar") =>
    run(async () => {
      if (!email.trim() || password.length < 6)
        throw new Error("Informe e-mail e senha (mínimo 6 caracteres).");
      const next =
        mode === "entrar"
          ? await signInAdmin(email, password)
          : await signUpAdmin(email, password);
      saveAdminSession(next);
      setSession(next);
      setPassword("");
      toast(
        next.role === "admin"
          ? "Login de admin ativo — o painel grava no banco."
          : "Conta criada/logada, mas ainda sem papel admin no banco.",
      );
    });

  const sync = () =>
    run(async () => {
      if (!session) return;
      const fresh = await ensureFreshSession(session);
      saveAdminSession(fresh);
      setSession(fresh);
      const report = await syncAdminStateToSupabase(fresh, state);
      setLastSync(new Date().toLocaleTimeString("pt-BR"));
      toast(
        `Gravado no banco: ${report.products} produtos, ${report.categories} categorias, ${report.coupons} cupons, ${report.zones} zonas e configurações.`,
      );
    });

  if (!session) {
    return (
      <section className="mt-5 rounded-3xl border border-amber-500/50 bg-amber-500/10 p-5" aria-label="Conexão com o banco">
        <h3 className="font-extrabold">Modo local — faça login de admin para gravar no banco</h3>
        <p className="mt-1 text-sm text-sand">
          O cardápio já vem do Supabase, mas edições do painel ficam só neste
          navegador até você entrar com a conta admin do Supabase Auth.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="E-mail do lojista">
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" placeholder="voce@exemplo.com" className={inputCls} />
          </Field>
          <Field label="Senha">
            <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password" placeholder="Sua senha do Supabase Auth" className={inputCls} />
          </Field>
          <div className="flex gap-2">
            <button className={btnPrimary} disabled={busy} onClick={() => login("entrar")}>Entrar</button>
            <button className={btnGhost} disabled={busy} onClick={() => login("criar")}>Criar conta</button>
          </div>
        </div>
        <button
          className={`${btnGhost} mt-3`}
          disabled={busy}
          onClick={() => { window.location.href = googleOAuthUrl(window.location.origin); }}
        >
          Entrar com Google (Supabase Auth)
        </button>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-300">{error}</p>}
      </section>
    );
  }

  const isAdmin = session.role === "admin";
  return (
    <section className={`mt-5 rounded-3xl border p-5 ${isAdmin ? "border-emerald-500/40 bg-emerald-500/5" : "border-amber-500/50 bg-amber-500/10"}`} aria-label="Conexão com o banco">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-extrabold">
            {isAdmin ? "Admin conectado ao banco" : "Logado, mas sem papel admin"}
          </h3>
          <p className="mt-0.5 text-sm text-sand">
            {session.email}
            {isAdmin
              ? " · edite no painel e grave com o botão ao lado."
              : " · promova esta conta a admin no SQL Editor (comando no adaptacao.sql) e entre de novo."}
            {lastSync ? ` Última gravação às ${lastSync}.` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <button className={btnPrimary} disabled={busy} onClick={sync}>
              {busy ? "Gravando…" : "Salvar no banco"}
            </button>
          )}
          <button
            className={btnGhost}
            disabled={busy}
            onClick={() => run(async () => { await signOutAdmin(session); setSession(null); toast("Você saiu da conta admin."); })}
          >
            Sair
          </button>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-300">{error}</p>}
    </section>
  );
}
