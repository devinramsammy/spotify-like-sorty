import { NextResponse } from "next/server";
import { cookies } from "next/headers";

interface SpotifyTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    console.error("Spotify authorization error:", error);
    return NextResponse.redirect(new URL("/?error=auth_failed", request.url));
  }

  if (!code || !state) {
    return NextResponse.json(
      { error: "Missing code or state parameter" },
      { status: 400 }
    );
  }

  const cookieStore = await cookies();
  const storedVerifier = cookieStore.get("spotify_pkce_verifier")?.value;
  const storedState = cookieStore.get("spotify_oauth_state")?.value;

  if (!storedVerifier || !storedState) {
    return NextResponse.json(
      { error: "Missing PKCE verifier or state in cookies" },
      { status: 400 }
    );
  }

  if (state !== storedState) {
    return NextResponse.json(
      { error: "Invalid state parameter" },
      { status: 400 }
    );
  }

  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;
  const clientId = process.env.SPOTIFY_CLIENT_ID;

  if (!redirectUri || !clientId) {
    return NextResponse.json(
      {
        error:
          "Missing SPOTIFY_REDIRECT_URI or SPOTIFY_CLIENT_ID environment variables",
      },
      { status: 500 }
    );
  }

  try {
    const tokenResponse = await fetch(
      "https://accounts.spotify.com/api/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: code,
          redirect_uri: redirectUri,
          client_id: clientId,
          code_verifier: storedVerifier,
        }),
      }
    );

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error("Token exchange failed:", errorText);
      return NextResponse.json(
        { error: "Failed to exchange authorization code for token" },
        { status: 500 }
      );
    }

    const tokenData: SpotifyTokenResponse = await tokenResponse.json();
    const accessToken = tokenData.access_token;

    cookieStore.set("spotify_access_token", accessToken, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: tokenData.expires_in || 3600,
    });

    cookieStore.delete("spotify_pkce_verifier");
    cookieStore.delete("spotify_oauth_state");

    const redirectUrl = new URL("/", request.url);
    redirectUrl.searchParams.set("access_token", accessToken);
    return NextResponse.redirect(redirectUrl);
  } catch (err) {
    console.error("Error in callback:", err);
    return NextResponse.json(
      { error: "Internal server error during authentication" },
      { status: 500 }
    );
  }
}
