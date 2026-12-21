import { NextRequest, NextResponse } from "next/server";

/**
 * Retorno do login com Google em modo redirect (Google Identity Services).
 *
 * O Google faz POST aqui com o ID token (campo `credential`) e o token
 * anti-CSRF (`g_csrf_token`, conferido com o cookie de mesmo nome).
 * Lemos nome/e-mail/foto do token, conferimos emissor, audiência e
 * validade, e devolvemos o cliente para a loja com um cookie de curta
 * duração que a loja consome para criar a conta/sessão local.
 *
 * Produção: validar também a ASSINATURA do token (chaves públicas do
 * Google) e criar a sessão no servidor com a conta em banco de dados.
 */
export async function POST(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const fail = () =>
    NextResponse.redirect(new URL("/?login=erro", origin), 303);

  try {
    const form = await request.formData();
    const credential = form.get("credential");
    const csrfBody = form.get("g_csrf_token");
    const csrfCookie = request.cookies.get("g_csrf_token")?.value;
    if (typeof credential !== "string" || !credential) return fail();
    if (!csrfBody || !csrfCookie || csrfBody !== csrfCookie) return fail();

    const payloadPart = credential.split(".")[1];
    if (!payloadPart) return fail();
    const payload = JSON.parse(
      Buffer.from(payloadPart, "base64url").toString("utf-8"),
    ) as Record<string, unknown>;

    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (clientId && payload.aud !== clientId) return fail();
    if (
      payload.iss !== "https://accounts.google.com" &&
      payload.iss !== "accounts.google.com"
    )
      return fail();
    if (typeof payload.exp === "number" && payload.exp * 1000 < Date.now())
      return fail();
    if (typeof payload.sub !== "string" || typeof payload.email !== "string")
      return fail();

    const profile = {
      sub: payload.sub,
      name:
        typeof payload.name === "string" && payload.name
          ? payload.name
          : payload.email,
      email: payload.email,
      picture:
        typeof payload.picture === "string" ? payload.picture : undefined,
      // E-mail já confirmado pelo Google (claim do ID token).
      emailVerified:
        payload.email_verified === true || payload.email_verified === "true",
    };

    const response = NextResponse.redirect(
      new URL("/?login=google", origin),
      303,
    );
    response.cookies.set(
      "brasa_google_profile",
      encodeURIComponent(JSON.stringify(profile)),
      { path: "/", maxAge: 300, sameSite: "lax" },
    );
    return response;
  } catch {
    return fail();
  }
}

export async function GET(request: NextRequest) {
  return NextResponse.redirect(new URL("/", request.nextUrl.origin), 303);
}
