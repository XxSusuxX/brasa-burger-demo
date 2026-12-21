"use client";

/**
 * Login com Google (Google Identity Services).
 *
 * Com um Client ID configurado (Configurações do admin ou
 * NEXT_PUBLIC_GOOGLE_CLIENT_ID), carrega o script oficial do Google e
 * faz o login real: o botão/One Tap devolve um ID token (JWT) do qual
 * lemos nome, e-mail e foto para montar a conta do cliente.
 *
 * Sem Client ID (demo pública), nada é carregado e a loja usa o seletor
 * de conta demonstrativo, rotulado como demonstração.
 *
 * Produção: o ID token precisa ser VALIDADO NO SERVIDOR (assinatura,
 * audience = Client ID, emissor) antes de criar sessão — ler o payload
 * no navegador, como aqui, serve para a demo, não como prova de identidade.
 */

export interface GoogleProfile {
  sub: string;
  name: string;
  email: string;
  picture?: string;
  /** Claim email_verified do ID token: e-mail já confirmado pelo Google. */
  emailVerified?: boolean;
}

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    ux_mode?: "popup" | "redirect";
    login_uri?: string;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: Record<string, unknown>,
  ) => void;
  prompt: () => void;
  disableAutoSelect: () => void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdApi } };
  }
}

export function resolveGoogleClientId(settingsClientId?: string): string {
  const fromEnv =
    typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
      : undefined;
  return (settingsClientId?.trim() || fromEnv?.trim() || "").trim();
}

export const isValidGoogleClientId = (id: string) =>
  /^[\w-]+\.apps\.googleusercontent\.com$/.test(id.trim());

let scriptPromise: Promise<boolean> | null = null;

function loadGoogleScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.google?.accounts?.id) return Promise.resolve(true);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(Boolean(window.google?.accounts?.id));
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

/** Decodifica o payload do ID token (sem validar assinatura — ver nota acima). */
export function decodeGoogleCredential(credential: string): GoogleProfile | null {
  try {
    const payload = credential.split(".")[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join(""),
    );
    const data = JSON.parse(json) as Record<string, unknown>;
    if (typeof data.sub !== "string" || typeof data.email !== "string") return null;
    return {
      sub: data.sub,
      name: typeof data.name === "string" && data.name ? data.name : data.email,
      email: data.email,
      picture: typeof data.picture === "string" ? data.picture : undefined,
      emailVerified: data.email_verified === true || data.email_verified === "true",
    };
  } catch {
    return null;
  }
}

/**
 * Inicializa o GIS e desenha o botão oficial do Google dentro de `parent`.
 * Retorna false se o script não carregar (offline/bloqueado).
 */
export async function renderGoogleButton(
  clientId: string,
  parent: HTMLElement,
  onProfile: (profile: GoogleProfile) => void,
  onError?: () => void,
): Promise<boolean> {
  const ok = await loadGoogleScript();
  if (!ok || !window.google) {
    onError?.();
    return false;
  }
  window.google.accounts.id.initialize({
    client_id: clientId,
    auto_select: false,
    cancel_on_tap_outside: true,
    // Redirect em vez de popup: popup é bloqueado por muitos navegadores
    // (erro GSI_LOGGER "Failed to open popup window"). No redirect, o
    // Google faz POST do ID token para /api/auth/google, que devolve o
    // cliente logado para a loja.
    ux_mode: "redirect",
    login_uri: `${window.location.origin}/api/auth/google`,
    callback: (response) => {
      const profile = response.credential
        ? decodeGoogleCredential(response.credential)
        : null;
      if (profile) onProfile(profile);
      else onError?.();
    },
  });
  parent.innerHTML = "";
  window.google.accounts.id.renderButton(parent, {
    type: "standard",
    theme: "filled_black",
    size: "large",
    text: "continue_with",
    shape: "pill",
    logo_alignment: "left",
    locale: "pt-BR",
    width: Math.min(360, Math.max(240, parent.clientWidth || 320)),
  });
  return true;
}

/** One Tap: pede a conta com um toque (só com Client ID real). */
export async function promptGoogleOneTap(
  clientId: string,
  onProfile: (profile: GoogleProfile) => void,
): Promise<boolean> {
  const ok = await loadGoogleScript();
  if (!ok || !window.google) return false;
  window.google.accounts.id.initialize({
    client_id: clientId,
    auto_select: true,
    cancel_on_tap_outside: true,
    callback: (response) => {
      const profile = response.credential
        ? decodeGoogleCredential(response.credential)
        : null;
      if (profile) onProfile(profile);
    },
  });
  window.google.accounts.id.prompt();
  return true;
}

export function googleSignOut() {
  try {
    window.google?.accounts?.id?.disableAutoSelect();
  } catch {
    /* sem GIS carregado: nada a fazer */
  }
}
