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
    <header className="border-b bg-background">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-6">
            <Link href="/" className="text-2xl font-bold">
              Spotify Like Sorty
            </Link>
            {accessToken && (
              <nav className="flex items-center gap-4">
                <Link
                  href="/sort-likes"
                  className={cn(
                    "text-sm font-medium transition-colors hover:text-primary",
                    pathname === "/sort-likes"
                      ? "text-foreground"
                      : "text-muted-foreground"
                  )}
                >
                  Sort Likes
                </Link>
                <Link
                  href="/playlists"
                  className={cn(
                    "text-sm font-medium transition-colors hover:text-primary",
                    pathname === "/playlists"
                      ? "text-foreground"
                      : "text-muted-foreground"
                  )}
                >
                  Playlist Management
                </Link>
              </nav>
            )}
          </div>
          {accessToken && (
            <Button onClick={handleSignOut} variant="outline">
              Sign Out
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
