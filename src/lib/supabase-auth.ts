import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase";

/**
 * Sessão do lojista no Supabase Auth (REST, sem SDK).
 * Login por e-mail/senha ou Google OAuth do próprio Supabase.
 * A sessão fica no localStorage; o token vai como Bearer nas escritas
 * e o RLS do banco decide o que cada conta pode gravar (admin escreve,
 * cliente não). Nenhum segredo entra aqui: só a publishable key pública.
 */
export interface AdminSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
  userId: string;
  email: string;
  role: "admin" | "customer" | "desconhecido";
}

const SESSION_KEY = "brasa-supabase-admin-session-v1";
type FetchFn = typeof fetch;

export function loadAdminSession(): AdminSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminSession;
    if (!parsed.accessToken || !parsed.userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAdminSession(session: AdminSession | null): void {
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* sessão só em memória nesta aba */
  }
}

interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  user?: { id: string; email?: string };
}

async function authPost(
  path: string,
  body: Record<string, unknown>,
  fetchFn: FetchFn,
): Promise<AuthTokenResponse> {
  const res = await fetchFn(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as AuthTokenResponse & {
    msg?: string;
    error_description?: string;
    message?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.msg || data.error_description || data.message || `Login falhou (HTTP ${res.status})`,
    );
  }
  return data;
}

/** Busca o papel (role) no profiles; cria o perfil na primeira vez. */
export async function fetchOrCreateProfile(
  session: Pick<AdminSession, "accessToken" | "userId" | "email">,
  fetchFn: FetchFn = fetch,
): Promise<AdminSession["role"]> {
  const headers = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    Authorization: `Bearer ${session.accessToken}`,
    "Content-Type": "application/json",
  };
  const res = await fetchFn(
    `${SUPABASE_URL}/rest/v1/profiles?id=eq.${session.userId}&select=role`,
    { headers },
  );
  if (res.ok) {
    const rows = (await res.json()) as { role?: string }[];
    if (rows[0]?.role === "admin" || rows[0]?.role === "customer")
      return rows[0].role;
  }
  // Primeira vez: cria o perfil como customer (o RLS impede auto-promoção;
  // Gabriel promove a admin pelo SQL do adaptacao.sql).
  await fetchFn(`${SUPABASE_URL}/rest/v1/profiles`, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=ignore-duplicates" },
    body: JSON.stringify({
      id: session.userId,
      email: session.email,
      role: "customer",
    }),
  }).catch(() => null);
  return "customer";
}

async function toSession(
  token: AuthTokenResponse,
  fetchFn: FetchFn,
): Promise<AdminSession> {
  const base = {
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    expiresAt: Date.now() + (token.expires_in ?? 3600) * 1000,
    userId: token.user?.id ?? "",
    email: token.user?.email ?? "",
  };
  const role = base.userId
    ? await fetchOrCreateProfile(base, fetchFn).catch(() => "desconhecido" as const)
    : "desconhecido";
  return { ...base, role };
}

export async function signInAdmin(
  email: string,
  password: string,
  fetchFn: FetchFn = fetch,
): Promise<AdminSession> {
  const token = await authPost(
    "token?grant_type=password",
    { email: email.trim(), password },
    fetchFn,
  );
  return toSession(token, fetchFn);
}

/** Cria a conta do lojista (confirmação por e-mail depende do projeto). */
export async function signUpAdmin(
  email: string,
  password: string,
  fetchFn: FetchFn = fetch,
): Promise<AdminSession> {
  const token = await authPost(
    "signup",
    { email: email.trim(), password },
    fetchFn,
  );
  return toSession(token, fetchFn);
}

/** Renova o token se estiver perto de expirar; devolve a sessão válida. */
export async function ensureFreshSession(
  session: AdminSession,
  fetchFn: FetchFn = fetch,
): Promise<AdminSession> {
  if (session.expiresAt - Date.now() > 60_000) return session;
  const token = await authPost(
    "token?grant_type=refresh_token",
    { refresh_token: session.refreshToken },
    fetchFn,
  );
  return toSession(token, fetchFn);
}

export async function signOutAdmin(
  session: AdminSession | null,
  fetchFn: FetchFn = fetch,
): Promise<void> {
  saveAdminSession(null);
  if (!session) return;
  await fetchFn(`${SUPABASE_URL}/auth/v1/logout`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${session.accessToken}`,
    },
  }).catch(() => null);
}

/**
 * URL do Google OAuth do Supabase. Exige o provedor Google ativado no
 * painel do Supabase (Authentication > Providers) com Client ID/secret
 * colados LÁ pelo Gabriel — nunca no código/chat. O retorno volta para
 * a loja com os tokens no hash, consumidos por consumeOAuthHash().
 */
export function googleOAuthUrl(origin: string): string {
  const redirect = encodeURIComponent(`${origin}/?admin=1`);
  return `${SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${redirect}`;
}

/** Consome #access_token=... do retorno OAuth e limpa o hash da URL. */
export async function consumeOAuthHash(
  fetchFn: FetchFn = fetch,
): Promise<AdminSession | null> {
  if (typeof window === "undefined") return null;
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const accessToken = hash.get("access_token");
  if (!accessToken) return null;
  const refreshToken = hash.get("refresh_token") ?? "";
  const expiresIn = Number(hash.get("expires_in") ?? 3600);
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  const res = await fetchFn(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id: string; email?: string };
  return toSession(
    {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: expiresIn,
      user,
    },
    fetchFn,
  );
}
