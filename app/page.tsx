"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useSpotifyStore } from "@/lib/store";
import { Header } from "@/components/Header";

export default function Home() {
  const { accessToken, setAccessToken } = useSpotifyStore();
  const router = useRouter();

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const token = params.get("access_token");
      if (token) {
        setAccessToken(token);
        window.history.replaceState(null, "", window.location.pathname);
        router.push("/sort-likes");
        return;
      }

      const cookies = document.cookie.split(";");
      const tokenCookie = cookies.find((c) =>
        c.trim().startsWith("spotify_access_token=")
      );
      if (tokenCookie && !accessToken) {
        const token = tokenCookie.split("=")[1];
        setAccessToken(token);
      }

      if (accessToken) {
        router.push("/sort-likes");
      }
    }
  }, [accessToken, setAccessToken, router]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="container mx-auto py-8 px-4">
        {!accessToken ? (
          <div className="mt-8 flex flex-col items-center justify-center min-h-[60vh]">
            <h1 className="text-4xl font-bold mb-4">Spotify Like Sorty</h1>
            <p className="text-muted-foreground mb-8 text-center max-w-md">
              Organize your Spotify liked songs into monthly playlists. Sign in
              to get started.
            </p>
            <Link
              href="/api/auth/spotify/login"
              className="inline-flex items-center justify-center rounded-md bg-[#1DB954] px-6 py-3 text-sm font-medium text-white hover:bg-[#1ed760] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1DB954] focus:ring-offset-2"
            >
              <svg
                className="mr-2 h-5 w-5"
                fill="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.42 1.56-.299.421-1.02.599-1.559.3z" />
              </svg>
              Sign in with Spotify
            </Link>
          </div>
        ) : (
          <div className="mt-8 flex items-center justify-center min-h-[60vh]">
            <p>Redirecting...</p>
          </div>
        )}
      </main>
    </div>
  );
}
