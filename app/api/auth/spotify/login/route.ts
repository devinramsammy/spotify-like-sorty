import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import crypto from "crypto";

function generateCodeVerifier(length: number = 128): string {
  const possible =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const values = crypto.randomBytes(length);
  return Array.from(values)
    .map((byte) => possible[byte % possible.length])
    .join("");
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const hash = crypto.createHash("sha256").update(verifier).digest();
  return hash.toString("base64url");
}

function generateState(): string {
  return crypto.randomBytes(16).toString("hex");
}

export async function GET() {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    return NextResponse.json(
      {
        error:
          "Missing SPOTIFY_CLIENT_ID or SPOTIFY_REDIRECT_URI environment variables",
      },
      { status: 500 }
    );
  }

  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  const state = generateState();

  const cookieStore = await cookies();
  cookieStore.set("spotify_pkce_verifier", codeVerifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
  });
  cookieStore.set("spotify_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
  });

  const authUrl = new URL("https://accounts.spotify.com/authorize");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: "user-library-read playlist-modify-public playlist-modify-private playlist-read-private",
    redirect_uri: redirectUri,
    state: state,
    code_challenge_method: "S256",
    code_challenge: codeChallenge,
  });

  authUrl.search = params.toString();

  return NextResponse.redirect(authUrl.toString());
}
