"use client";

import { useEffect, useState } from "react";
import { useSpotifyStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { handleAuthError } from "@/lib/auth-utils";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

interface SpotifyPlaylist {
  id: string;
  name: string;
  description: string | null;
  public: boolean;
  tracks: {
    href: string;
    total: number;
  };
  owner: {
    display_name: string;
    id: string;
  };
  images: Array<{
    url: string;
    height: number | null;
    width: number | null;
  }>;
  external_urls: {
    spotify: string;
  };
}

export default function PlaylistsPage() {
  const { accessToken, setAccessToken } = useSpotifyStore();
  const [playlists, setPlaylists] = useState<SpotifyPlaylist[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingPlaylists, setDeletingPlaylists] = useState<Set<string>>(
    new Set()
  );
  const [deletingAll, setDeletingAll] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const token = params.get("access_token");
      if (token) {
        setAccessToken(token);
        window.history.replaceState(null, "", window.location.pathname);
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
    }
  }, [accessToken, setAccessToken]);

  const fetchPlaylists = async () => {
    if (!accessToken) {
      toast.error("No access token found. Please sign in again.");
      setError("No access token found. Please sign in again.");
      return;
    }

    setPlaylistsLoading(true);
    setError(null);
    try {
      const [playlistsResponse, meResponse] = await Promise.all([
        fetch("/api/playlists", {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }),
        fetch("/api/me", {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }),
      ]);

      if (!playlistsResponse.ok) {
        const loggedOut = await handleAuthError(playlistsResponse);
        if (loggedOut) return;
        const data = await playlistsResponse.json();
        throw new Error(data.error || "Failed to fetch playlists");
      }

      if (!meResponse.ok) {
        const loggedOut = await handleAuthError(meResponse);
        if (loggedOut) return;
        const data = await meResponse.json();
        throw new Error(data.error || "Failed to fetch user info");
      }

      const playlistsData = await playlistsResponse.json();
      const meData = await meResponse.json();

      setPlaylists(playlistsData.playlists);
      setUserId(meData.id);
      toast.success(
        `Loaded ${playlistsData.playlists.length} playlist${
          playlistsData.playlists.length !== 1 ? "s" : ""
        }`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to fetch playlists";
      toast.error(message);
      setError(message);
      console.error("Error fetching playlists:", err);
    } finally {
      setPlaylistsLoading(false);
    }
  };

  const deletePlaylist = async (playlistId: string) => {
    if (!accessToken) {
      toast.error("No access token found. Please sign in again.");
      setError("No access token found. Please sign in again.");
      return;
    }

    const playlist = playlists.find((p) => p.id === playlistId);
    const playlistName = playlist?.name || "playlist";

    setDeletingPlaylists((prev) => new Set(prev).add(playlistId));
    setError(null);

    try {
      const response = await fetch(`/api/playlists/${playlistId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        const loggedOut = await handleAuthError(response);
        if (loggedOut) return;
        const data = await response.json();
        throw new Error(data.error || "Failed to delete playlist");
      }

      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      toast.success(`Deleted ${playlistName}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to delete playlist";
      toast.error(message);
      setError(message);
      console.error("Error deleting playlist:", err);
    } finally {
      setDeletingPlaylists((prev) => {
        const next = new Set(prev);
        next.delete(playlistId);
        return next;
      });
    }
  };

  const deleteAllPlaylists = async () => {
    if (!accessToken) {
      toast.error("No access token found. Please sign in again.");
      setError("No access token found. Please sign in again.");
      return;
    }

    if (
      !confirm(
        "Are you sure you want to delete all your playlists? This action cannot be undone."
      )
    ) {
      return;
    }

    setDeletingAll(true);
    setError(null);

    try {
      const response = await fetch("/api/playlists", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        const loggedOut = await handleAuthError(response);
        if (loggedOut) return;
        const data = await response.json();
        throw new Error(data.error || "Failed to delete all playlists");
      }

      const data = await response.json();
      setPlaylists([]);
      toast.success(
        `Successfully deleted ${data.deleted} playlist${
          data.deleted !== 1 ? "s" : ""
        }`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to delete all playlists";
      toast.error(message);
      setError(message);
      console.error("Error deleting all playlists:", err);
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {!accessToken ? (
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
          <h2 className="text-2xl font-bold mb-4">Please Sign In</h2>
          <p className="text-muted-foreground mb-6">
            You need to be signed in to Spotify to manage your playlists.
          </p>
          <Link href="/api/auth/spotify/login">
            <Button className="bg-[#1DB954] hover:bg-[#1ed760] text-white">
              Sign in with Spotify
            </Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {error && (
            <div className="p-4 bg-destructive/10 text-destructive rounded-md border border-destructive/20">
              {error}
            </div>
          )}

          {playlists.length > 0 && (
            <div className="flex justify-end">
              <Button
                onClick={deleteAllPlaylists}
                disabled={deletingAll}
                variant="destructive"
              >
                {deletingAll ? "Deleting..." : "Delete All Playlists"}
              </Button>
            </div>
          )}

          {playlistsLoading && (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground mb-4" />
              <p className="text-muted-foreground">Loading playlists...</p>
            </div>
          )}

          {playlists.length === 0 && !playlistsLoading && (
            <div className="text-center py-10">
              <p className="text-muted-foreground">
                No playlists found or loaded yet.
              </p>
              <Button onClick={fetchPlaylists} variant="link">
                Load Playlists
              </Button>
            </div>
          )}

          {playlists.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {playlists.map((playlist) => (
                <Card
                  key={playlist.id}
                  className="overflow-hidden flex flex-col hover:border-primary/50 transition-colors"
                >
                  {playlist.images && playlist.images.length > 0 && (
                    <div className="aspect-square w-full overflow-hidden bg-muted">
                      <img
                        src={playlist.images[0].url}
                        alt={playlist.name}
                        className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                    </div>
                  )}
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="line-clamp-1 text-base">
                      <a
                        href={playlist.external_urls.spotify}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline hover:text-primary"
                      >
                        {playlist.name}
                      </a>
                    </CardTitle>
                    <CardDescription className="line-clamp-2 text-xs">
                      {playlist.description || "No description"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 py-2 flex-1">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <Badge variant="secondary" className="font-normal">
                        {playlist.tracks.total} tracks
                      </Badge>
                      <span className="capitalize">
                        {playlist.public ? "Public" : "Private"}
                      </span>
                    </div>
                    <div className="mt-2 text-xs text-muted-foreground truncate">
                      By {playlist.owner.display_name}
                    </div>
                  </CardContent>
                  {userId && playlist.owner.id === userId && (
                    <CardFooter className="p-4 pt-2">
                      <Button
                        onClick={() => deletePlaylist(playlist.id)}
                        disabled={deletingPlaylists.has(playlist.id)}
                        variant="destructive"
                        size="sm"
                        className="w-full"
                      >
                        {deletingPlaylists.has(playlist.id)
                          ? "Deleting..."
                          : "Delete"}
                      </Button>
                    </CardFooter>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
