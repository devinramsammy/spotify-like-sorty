"use client";

import { useEffect, useState } from "react";
import { useSpotifyStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Header } from "@/components/Header";
import Link from "next/link";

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
        const data = await playlistsResponse.json();
        throw new Error(data.error || "Failed to fetch playlists");
      }

      if (!meResponse.ok) {
        const data = await meResponse.json();
        throw new Error(data.error || "Failed to fetch user info");
      }

      const playlistsData = await playlistsResponse.json();
      const meData = await meResponse.json();

      setPlaylists(playlistsData.playlists);
      setUserId(meData.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to fetch playlists"
      );
      console.error("Error fetching playlists:", err);
    } finally {
      setPlaylistsLoading(false);
    }
  };

  const deletePlaylist = async (playlistId: string) => {
    if (!accessToken) {
      setError("No access token found. Please sign in again.");
      return;
    }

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
        const data = await response.json();
        throw new Error(data.error || "Failed to delete playlist");
      }

      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete playlist"
      );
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
        const data = await response.json();
        throw new Error(data.error || "Failed to delete all playlists");
      }

      const data = await response.json();
      setPlaylists([]);
      alert(`Successfully deleted ${data.deleted} playlist(s).`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete all playlists"
      );
      console.error("Error deleting all playlists:", err);
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="container mx-auto py-8 px-4">
        {!accessToken ? (
          <div className="mt-8">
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
          <div className="mt-8">
            <h1 className="text-4xl font-bold mb-6">Playlist Management</h1>
            <div className="flex gap-4 flex-wrap mb-6">
              <Button
                onClick={fetchPlaylists}
                disabled={playlistsLoading}
                className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
              >
                {playlistsLoading ? "Loading..." : "Fetch Playlists"}
              </Button>
            </div>

            {error && (
              <div className="mt-4 p-4 bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200 rounded-md">
                {error}
              </div>
            )}

            {playlists.length > 0 && (
              <div className="mt-8">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-bold">Your Playlists</h2>
                  <Button
                    onClick={deleteAllPlaylists}
                    disabled={deletingAll}
                    variant="destructive"
                  >
                    {deletingAll ? "Deleting..." : "Delete All Playlists"}
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {playlists.map((playlist) => (
                    <div
                      key={playlist.id}
                      className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 hover:shadow-lg transition-shadow"
                    >
                      {playlist.images && playlist.images.length > 0 && (
                        <img
                          src={playlist.images[0].url}
                          alt={playlist.name}
                          className="w-full h-48 object-cover rounded-md mb-3"
                        />
                      )}
                      <h3 className="text-lg font-semibold mb-2">
                        <a
                          href={playlist.external_urls.spotify}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1DB954] hover:text-[#1ed760]"
                        >
                          {playlist.name}
                        </a>
                      </h3>
                      {playlist.description && (
                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-2 line-clamp-2">
                          {playlist.description}
                        </p>
                      )}
                      <div className="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400">
                        <span>{playlist.tracks.total} tracks</span>
                        <span className="capitalize">
                          {playlist.public ? "Public" : "Private"}
                        </span>
                      </div>
                      <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                        By {playlist.owner.display_name}
                      </div>
                      {userId && playlist.owner.id === userId && (
                        <div className="mt-3">
                          <Button
                            onClick={() => deletePlaylist(playlist.id)}
                            disabled={deletingPlaylists.has(playlist.id)}
                            variant="destructive"
                            size="sm"
                            className="w-full"
                          >
                            {deletingPlaylists.has(playlist.id)
                              ? "Deleting..."
                              : "Delete Playlist"}
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

