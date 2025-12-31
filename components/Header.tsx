"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSpotifyStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Header() {
  const pathname = usePathname();
  const { accessToken, clearToken } = useSpotifyStore();

  const handleSignOut = () => {
    clearToken();
    document.cookie =
      "spotify_access_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    window.location.href = "/";
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 max-w-screen-2xl items-center px-4 md:px-8">
        <div className="mr-4 hidden md:flex">
          <Link href="/sort-likes" className="mr-6 flex items-center space-x-2">
            <span className="hidden font-bold sm:inline-block">
              Spotify Like Sorty
            </span>
          </Link>
          {accessToken && (
            <nav className="flex items-center gap-6 text-sm">
              <Link
                href="/sort-likes"
                className={cn(
                  "transition-colors hover:text-foreground/80",
                  pathname === "/sort-likes"
                    ? "text-foreground"
                    : "text-foreground/60"
                )}
              >
                Sort Likes
              </Link>
              <Link
                href="/playlists"
                className={cn(
                  "transition-colors hover:text-foreground/80",
                  pathname === "/playlists"
                    ? "text-foreground"
                    : "text-foreground/60"
                )}
              >
                Playlists
              </Link>
            </nav>
          )}
        </div>
        <div className="flex flex-1 items-center justify-between space-x-2 md:justify-end">
          <div className="w-full flex-1 md:w-auto md:flex-none" />
          {accessToken ? (
            <Button onClick={handleSignOut} variant="ghost" size="sm">
              Sign Out
            </Button>
          ) : (
            <Link href="/api/auth/spotify/login">
              <Button
                variant="default"
                size="sm"
                className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
              >
                Sign In
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
