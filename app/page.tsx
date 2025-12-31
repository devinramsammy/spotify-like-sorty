"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { useSpotifyStore } from "@/lib/store";

interface SpotifyTrack {
  added_at: string;
  track: {
    id: string;
    name: string;
    artists: Array<{ name: string }>;
    album: {
      name: string;
    };
    external_urls: {
      spotify: string;
    };
  };
}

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

interface NormalizedTrack {
  id: string;
  name: string;
  artists: string[];
  album?: string;
  external_urls: {
    spotify: string;
  };
}

interface PreviewResult {
  monthKey: string;
  playlistId: string | null;
  playlistName: string | null;
  exists: boolean;
  tracksToAdd: NormalizedTrack[];
  tracksToRemove: NormalizedTrack[];
  duplicateWarning: boolean;
}

function getMonthKey(date: Date): string {
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${month} ${year}`;
}

export default function Home() {
  const { accessToken, setAccessToken, clearToken } = useSpotifyStore();
  const [songs, setSongs] = useState<SpotifyTrack[]>([]);
  const [playlists, setPlaylists] = useState<SpotifyPlaylist[]>([]);
  const [loading, setLoading] = useState(false);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewResults, setPreviewResults] = useState<PreviewResult[]>([]);
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [applyingMonths, setApplyingMonths] = useState<Set<string>>(new Set());
  const [applyingAll, setApplyingAll] = useState(false);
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

  const fetchLikedSongs = async () => {
    if (!accessToken) {
      setError("No access token found. Please sign in again.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/songs", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to fetch songs");
      }
      const data = await response.json();
      setSongs(data.tracks);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch songs");
      console.error("Error fetching songs:", err);
    } finally {
      setLoading(false);
    }
  };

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

  const previewPlaylists = async () => {
    if (!accessToken) {
      setError("No access token found. Please sign in again.");
      return;
    }

    setPreviewLoading(true);
    setError(null);
    setPreviewResults([]);

    try {
      const [songsResponse, playlistsResponse, meResponse] = await Promise.all([
        fetch("/api/songs", {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }),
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

      if (!songsResponse.ok) {
        const data = await songsResponse.json();
        throw new Error(data.error || "Failed to fetch songs");
      }
      if (!playlistsResponse.ok) {
        const data = await playlistsResponse.json();
        throw new Error(data.error || "Failed to fetch playlists");
      }
      if (!meResponse.ok) {
        const data = await meResponse.json();
        throw new Error(data.error || "Failed to fetch user info");
      }

      const songsData = await songsResponse.json();
      const playlistsData = await playlistsResponse.json();
      const meData = await meResponse.json();

      const likedSongs: SpotifyTrack[] = songsData.tracks;
      const allPlaylists: SpotifyPlaylist[] = playlistsData.playlists;
      const userId: string = meData.id;

      const ownedPlaylists = allPlaylists.filter((p) => p.owner.id === userId);

      const songsByMonth = new Map<string, SpotifyTrack[]>();
      let skippedSongs = 0;

      for (const song of likedSongs) {
        if (!song.track?.id) {
          skippedSongs++;
          continue;
        }
        const addedDate = new Date(song.added_at);
        const monthKey = getMonthKey(addedDate);
        if (!songsByMonth.has(monthKey)) {
          songsByMonth.set(monthKey, []);
        }
        songsByMonth.get(monthKey)!.push(song);
      }

      const normalizeTrack = (song: SpotifyTrack): NormalizedTrack => ({
        id: song.track.id,
        name: song.track.name,
        artists: song.track.artists.map((a) => a.name),
        album: song.track.album?.name,
        external_urls: song.track.external_urls,
      });

      const results: PreviewResult[] = [];
      const playlistNameMap = new Map<string, SpotifyPlaylist[]>();

      for (const playlist of ownedPlaylists) {
        if (!playlistNameMap.has(playlist.name)) {
          playlistNameMap.set(playlist.name, []);
        }
        playlistNameMap.get(playlist.name)!.push(playlist);
      }

      for (const [monthKey, monthSongs] of songsByMonth.entries()) {
        const normalizedMonthTracks = monthSongs
          .filter((s) => s.track?.id)
          .map(normalizeTrack);
        const monthTrackIds = new Set(normalizedMonthTracks.map((t) => t.id));

        const matchingPlaylists = playlistNameMap.get(monthKey) || [];
        const playlist = matchingPlaylists[0] || null;
        const duplicateWarning = matchingPlaylists.length > 1;

        if (playlist) {
          const tracksResponse = await fetch(
            `/api/playlists/${playlist.id}/tracks`,
            {
              headers: {
                Authorization: `Bearer ${accessToken}`,
              },
            }
          );

          if (!tracksResponse.ok) {
            console.error(`Failed to fetch tracks for playlist ${playlist.id}`);
            results.push({
              monthKey,
              playlistId: playlist.id,
              playlistName: playlist.name,
              exists: true,
              tracksToAdd: normalizedMonthTracks,
              tracksToRemove: [],
              duplicateWarning,
            });
            continue;
          }

          const tracksData = await tracksResponse.json();
          const playlistTracks: NormalizedTrack[] = tracksData.tracks;
          const playlistTrackIds = new Set(playlistTracks.map((t) => t.id));

          const tracksToAdd = normalizedMonthTracks.filter(
            (t) => !playlistTrackIds.has(t.id)
          );
          const tracksToRemove = playlistTracks.filter(
            (t) => !monthTrackIds.has(t.id)
          );

          results.push({
            monthKey,
            playlistId: playlist.id,
            playlistName: playlist.name,
            exists: true,
            tracksToAdd,
            tracksToRemove,
            duplicateWarning,
          });
        } else {
          results.push({
            monthKey,
            playlistId: null,
            playlistName: null,
            exists: false,
            tracksToAdd: normalizedMonthTracks,
            tracksToRemove: [],
            duplicateWarning: false,
          });
        }
      }

      const monthNames: Record<string, number> = {
        Jan: 0,
        Feb: 1,
        Mar: 2,
        Apr: 3,
        May: 4,
        Jun: 5,
        Jul: 6,
        Aug: 7,
        Sep: 8,
        Oct: 9,
        Nov: 10,
        Dec: 11,
      };
      results.sort((a, b) => {
        const [monthA, yearA] = a.monthKey.split(" ");
        const [monthB, yearB] = b.monthKey.split(" ");
        const yearDiff = parseInt(yearB) - parseInt(yearA);
        if (yearDiff !== 0) return yearDiff;
        return (monthNames[monthB] || 0) - (monthNames[monthA] || 0);
      });

      setPreviewResults(results);
      if (skippedSongs > 0) {
        console.warn(`Skipped ${skippedSongs} songs without track IDs`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to preview playlists"
      );
      console.error("Error previewing playlists:", err);
    } finally {
      setPreviewLoading(false);
    }
  };

  const toggleMonthExpansion = (monthKey: string) => {
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(monthKey)) {
        next.delete(monthKey);
      } else {
        next.add(monthKey);
      }
      return next;
    });
  };

  const handleSignOut = () => {
    clearToken();
    document.cookie =
      "spotify_access_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    setSongs([]);
    setPlaylists([]);
    setPreviewResults([]);
    setExpandedMonths(new Set());
    setError(null);
  };

  const applyPlaylistChanges = async (result: PreviewResult) => {
    if (!accessToken) {
      setError("No access token found. Please sign in again.");
      return;
    }

    if (result.tracksToAdd.length === 0 && result.tracksToRemove.length === 0) {
      return;
    }

    setApplyingMonths((prev) => new Set(prev).add(result.monthKey));
    setError(null);

    try {
      let playlistId = result.playlistId;

      if (!playlistId) {
        const createResponse = await fetch("/api/playlists", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: result.monthKey,
            description: `Playlist for ${result.monthKey}`,
            public: false,
          }),
        });

        if (!createResponse.ok) {
          const data = await createResponse.json();
          throw new Error(data.error || "Failed to create playlist");
        }

        const createData = await createResponse.json();
        playlistId = createData.playlist.id;
      }

      if (result.tracksToRemove.length > 0) {
        const removeResponse = await fetch(
          `/api/playlists/${playlistId}/tracks`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              trackIds: result.tracksToRemove.map((t) => t.id),
            }),
          }
        );

        if (!removeResponse.ok) {
          const data = await removeResponse.json();
          throw new Error(data.error || "Failed to remove tracks");
        }
      }

      if (result.tracksToAdd.length > 0) {
        const addResponse = await fetch(`/api/playlists/${playlistId}/tracks`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            trackIds: result.tracksToAdd.map((t) => t.id),
          }),
        });

        if (!addResponse.ok) {
          const data = await addResponse.json();
          throw new Error(data.error || "Failed to add tracks");
        }
      }

      setPreviewResults((prev) =>
        prev.map((r) =>
          r.monthKey === result.monthKey
            ? {
                ...r,
                playlistId,
                playlistName: result.monthKey,
                exists: true,
                tracksToAdd: [],
                tracksToRemove: [],
              }
            : r
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply changes");
      console.error("Error applying playlist changes:", err);
    } finally {
      setApplyingMonths((prev) => {
        const next = new Set(prev);
        next.delete(result.monthKey);
        return next;
      });
    }
  };

  const applyAllChanges = async () => {
    if (!accessToken) {
      setError("No access token found. Please sign in again.");
      return;
    }

    const resultsToApply = previewResults.filter(
      (r) => r.tracksToAdd.length > 0 || r.tracksToRemove.length > 0
    );

    if (resultsToApply.length === 0) {
      return;
    }

    const monthNames: Record<string, number> = {
      Jan: 0,
      Feb: 1,
      Mar: 2,
      Apr: 3,
      May: 4,
      Jun: 5,
      Jul: 6,
      Aug: 7,
      Sep: 8,
      Oct: 9,
      Nov: 10,
      Dec: 11,
    };

    const sortedResults = [...resultsToApply].sort((a, b) => {
      const [monthA, yearA] = a.monthKey.split(" ");
      const [monthB, yearB] = b.monthKey.split(" ");
      const yearDiff = parseInt(yearA) - parseInt(yearB);
      if (yearDiff !== 0) return yearDiff;
      return (monthNames[monthA] || 0) - (monthNames[monthB] || 0);
    });

    setApplyingAll(true);
    setError(null);

    try {
      for (const result of sortedResults) {
        await applyPlaylistChanges(result);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to apply all changes"
      );
      console.error("Error applying all changes:", err);
    } finally {
      setApplyingAll(false);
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
      <main className="container mx-auto py-8 px-4">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-4xl font-bold">Spotify Like Sorty</h1>
          {accessToken && (
            <button
              onClick={handleSignOut}
              className="inline-flex items-center justify-center rounded-md bg-gray-600 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
            >
              Sign Out
            </button>
          )}
        </div>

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
            <div className="flex gap-4 flex-wrap">
              <button
                onClick={fetchLikedSongs}
                disabled={loading}
                className="inline-flex items-center justify-center rounded-md bg-[#1DB954] px-6 py-3 text-sm font-medium text-white hover:bg-[#1ed760] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1DB954] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Loading..." : "Fetch Liked Songs"}
              </button>
              <button
                onClick={fetchPlaylists}
                disabled={playlistsLoading}
                className="inline-flex items-center justify-center rounded-md bg-[#1DB954] px-6 py-3 text-sm font-medium text-white hover:bg-[#1ed760] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1DB954] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {playlistsLoading ? "Loading..." : "Fetch Playlists"}
              </button>
              <button
                onClick={previewPlaylists}
                disabled={previewLoading}
                className="inline-flex items-center justify-center rounded-md bg-[#1DB954] px-6 py-3 text-sm font-medium text-white hover:bg-[#1ed760] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1DB954] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {previewLoading ? "Loading..." : "Preview Playlists"}
              </button>
            </div>

            {error && (
              <div className="mt-4 p-4 bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200 rounded-md">
                {error}
              </div>
            )}

            {songs.length > 0 && (
              <div className="mt-8 overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                  <thead className="bg-gray-50 dark:bg-gray-800">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        #
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        Song
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        Artist
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        Album
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        Added
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                    {songs.map((item, index) => {
                      const track = item.track;
                      const artists = track.artists
                        .map((a) => a.name)
                        .join(", ");
                      const addedDate = new Date(
                        item.added_at
                      ).toLocaleDateString();
                      return (
                        <tr
                          key={track.id}
                          className="hover:bg-gray-50 dark:hover:bg-gray-800"
                        >
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                            {index + 1}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">
                            <a
                              href={track.external_urls.spotify}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#1DB954] hover:text-[#1ed760]"
                            >
                              {track.name}
                            </a>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                            {artists}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                            {track.album.name}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                            {addedDate}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {previewResults.length > 0 && (
              <div className="mt-8">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-bold">Preview Playlists</h2>
                  <button
                    onClick={applyAllChanges}
                    disabled={
                      applyingAll ||
                      previewResults.every(
                        (r) =>
                          r.tracksToAdd.length === 0 &&
                          r.tracksToRemove.length === 0
                      )
                    }
                    className="inline-flex items-center justify-center rounded-md bg-[#1DB954] px-6 py-3 text-sm font-medium text-white hover:bg-[#1ed760] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1DB954] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {applyingAll ? "Applying..." : "Apply All Changes"}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-800">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          Month
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          To Add
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          To Remove
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          Details
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                      {previewResults.map((result) => (
                        <Fragment key={result.monthKey}>
                          <tr
                            key={result.monthKey}
                            className="hover:bg-gray-50 dark:hover:bg-gray-800"
                          >
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">
                              {result.monthKey}
                              {result.duplicateWarning && (
                                <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
                                  Duplicate name detected
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                              {result.exists ? (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                                  Exists
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                                  Would Create
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                              {result.tracksToAdd.length}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                              {result.tracksToRemove.length}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                              {(result.tracksToAdd.length > 0 ||
                                result.tracksToRemove.length > 0) && (
                                <button
                                  onClick={() =>
                                    toggleMonthExpansion(result.monthKey)
                                  }
                                  className="text-[#1DB954] hover:text-[#1ed760] font-medium"
                                >
                                  {expandedMonths.has(result.monthKey)
                                    ? "Hide"
                                    : "Show"}
                                </button>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                              {(result.tracksToAdd.length > 0 ||
                                result.tracksToRemove.length > 0) && (
                                <button
                                  onClick={() => applyPlaylistChanges(result)}
                                  disabled={applyingMonths.has(result.monthKey)}
                                  className="inline-flex items-center justify-center rounded-md bg-[#1DB954] px-4 py-2 text-xs font-medium text-white hover:bg-[#1ed760] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1DB954] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {applyingMonths.has(result.monthKey)
                                    ? "Applying..."
                                    : "Apply Changes"}
                                </button>
                              )}
                            </td>
                          </tr>
                          {expandedMonths.has(result.monthKey) && (
                            <tr>
                              <td colSpan={6} className="px-6 py-4">
                                <div className="space-y-4">
                                  {result.tracksToAdd.length > 0 && (
                                    <div>
                                      <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                                        Tracks to Add (
                                        {result.tracksToAdd.length})
                                      </h4>
                                      <ul className="list-disc list-inside space-y-1 text-sm text-gray-600 dark:text-gray-400">
                                        {result.tracksToAdd.map((track) => (
                                          <li key={track.id}>
                                            <a
                                              href={track.external_urls.spotify}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="text-[#1DB954] hover:text-[#1ed760]"
                                            >
                                              {track.name} -{" "}
                                              {track.artists.join(", ")}
                                            </a>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {result.tracksToRemove.length > 0 && (
                                    <div>
                                      <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                                        Tracks to Remove (
                                        {result.tracksToRemove.length})
                                      </h4>
                                      <ul className="list-disc list-inside space-y-1 text-sm text-gray-600 dark:text-gray-400">
                                        {result.tracksToRemove.map((track) => (
                                          <li key={track.id}>
                                            <a
                                              href={track.external_urls.spotify}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="text-[#1DB954] hover:text-[#1ed760]"
                                            >
                                              {track.name} -{" "}
                                              {track.artists.join(", ")}
                                            </a>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {playlists.length > 0 && (
              <div className="mt-8">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-bold">Your Playlists</h2>
                  <button
                    onClick={deleteAllPlaylists}
                    disabled={deletingAll}
                    className="inline-flex items-center justify-center rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {deletingAll ? "Deleting..." : "Delete All Playlists"}
                  </button>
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
                          <button
                            onClick={() => deletePlaylist(playlist.id)}
                            disabled={deletingPlaylists.has(playlist.id)}
                            className="w-full inline-flex items-center justify-center rounded-md bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {deletingPlaylists.has(playlist.id)
                              ? "Deleting..."
                              : "Delete Playlist"}
                          </button>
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
