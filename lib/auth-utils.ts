"use client";

import { useSpotifyStore } from "@/lib/store";

export async function logout() {
  const { clearToken } = useSpotifyStore.getState();

  clearToken();

  document.cookie =
    "spotify_access_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
  document.cookie =
    "spotify_refresh_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
  document.cookie =
    "spotify_token_expires_at=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";

  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch (err) {
    console.error("Error calling logout API:", err);
  }

  window.location.href = "/";
}

export async function handleAuthError(response: Response): Promise<boolean> {
  if (response.status === 401) {
    if (response.headers.get("X-Logout-Required") === "true") {
      await logout();
      return true;
    }

    const clonedResponse = response.clone();
    try {
      const data = await clonedResponse.json();
      if (
        data.error?.includes("sign in again") ||
        data.error?.includes("Session expired")
      ) {
        await logout();
        return true;
      }
    } catch {
      // ignore
    }
  }
  return false;
}
