import { cookies } from "next/headers";

interface SpotifyTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
}

export async function getValidAccessToken(
  request?: Request
): Promise<string | null> {
  const cookieStore = await cookies();

  const cookieAccessToken = cookieStore.get("spotify_access_token")?.value;
  const refreshToken = cookieStore.get("spotify_refresh_token")?.value;
  const expiresAtStr = cookieStore.get("spotify_token_expires_at")?.value;

  let validAccessToken: string | null = cookieAccessToken || null;

  if (cookieAccessToken && expiresAtStr) {
    const expiresAt = parseInt(expiresAtStr, 10);
    const now = Date.now();

    if (now >= expiresAt - 300000) {
      if (refreshToken) {
        try {
          validAccessToken = await refreshAccessToken(refreshToken);
        } catch (err) {
          return null;
        }
      } else {
        validAccessToken = null;
      }
    }
  } else if (cookieAccessToken && !expiresAtStr) {
    if (refreshToken) {
      try {
        validAccessToken = await refreshAccessToken(refreshToken);
      } catch (err) {
        return null;
      }
    } else {
      validAccessToken = null;
    }
  } else if (!cookieAccessToken && refreshToken) {
    try {
      validAccessToken = await refreshAccessToken(refreshToken);
    } catch (err) {
      return null;
    }
  }

  if (validAccessToken) {
    return validAccessToken;
  }

  if (request) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      return authHeader.substring(7);
    }
  }

  return null;
}

async function refreshAccessToken(
  refreshToken: string
): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;

  if (!clientId) {
    console.error("SPOTIFY_CLIENT_ID environment variable is missing");
    return null;
  }

  try {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Token refresh failed:", errorText);
      await clearTokens();
      throw new Error("REFRESH_TOKEN_FAILED");
    }

    const tokenData: SpotifyTokenResponse = await response.json();
    const newAccessToken = tokenData.access_token;
    const expiresIn = tokenData.expires_in || 3600;
    const expiresAt = Date.now() + expiresIn * 1000;

    const cookieStore = await cookies();
    cookieStore.set("spotify_access_token", newAccessToken, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: expiresIn,
    });

    cookieStore.set("spotify_token_expires_at", expiresAt.toString(), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: expiresIn + 86400,
    });

    if (tokenData.refresh_token) {
      cookieStore.set("spotify_refresh_token", tokenData.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 365,
      });
    }

    return newAccessToken;
  } catch (err) {
    console.error("Error refreshing token:", err);
    if (err instanceof Error && err.message === "REFRESH_TOKEN_FAILED") {
      throw err;
    }
    return null;
  }
}

export async function storeTokens(
  tokenData: SpotifyTokenResponse
): Promise<void> {
  const cookieStore = await cookies();
  const accessToken = tokenData.access_token;
  const refreshToken = tokenData.refresh_token;
  const expiresIn = tokenData.expires_in || 3600;
  const expiresAt = Date.now() + expiresIn * 1000;

  cookieStore.set("spotify_access_token", accessToken, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: expiresIn,
  });

  cookieStore.set("spotify_token_expires_at", expiresAt.toString(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: expiresIn + 86400,
  });

  if (refreshToken) {
    cookieStore.set("spotify_refresh_token", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
}

export async function clearTokens(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete("spotify_access_token");
  cookieStore.delete("spotify_refresh_token");
  cookieStore.delete("spotify_token_expires_at");
}
