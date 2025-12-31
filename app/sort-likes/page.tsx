"use client";

import { Fragment, useEffect, useState } from "react";
import { useSpotifyStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Header } from "@/components/Header";
import Link from "next/link";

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

export default function SortLikesPage() {
  const { accessToken, setAccessToken } = useSpotifyStore();
  const [songs, setSongs] = useState<SpotifyTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewResults, setPreviewResults] = useState<PreviewResult[]>([]);
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [applyingMonths, setApplyingMonths] = useState<Set<string>>(new Set());
  const [applyingAll, setApplyingAll] = useState(false);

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
      const allPlaylists = playlistsData.playlists;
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
      const playlistNameMap = new Map<string, typeof allPlaylists>();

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
            <h1 className="text-4xl font-bold mb-6">Sort Likes</h1>
            <div className="flex gap-4 flex-wrap mb-6">
              <Button
                onClick={fetchLikedSongs}
                disabled={loading}
                className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
              >
                {loading ? "Loading..." : "Fetch Liked Songs"}
              </Button>
              <Button
                onClick={previewPlaylists}
                disabled={previewLoading}
                className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
              >
                {previewLoading ? "Loading..." : "Preview Playlists"}
              </Button>
            </div>

            {error && (
              <div className="mt-4 p-4 bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200 rounded-md">
                {error}
              </div>
            )}

            {songs.length > 0 && (
              <div className="mt-8">
                <h2 className="text-2xl font-bold mb-4">Liked Songs</h2>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Song</TableHead>
                      <TableHead>Artist</TableHead>
                      <TableHead>Album</TableHead>
                      <TableHead>Added</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {songs.map((item, index) => {
                      const track = item.track;
                      const artists = track.artists
                        .map((a) => a.name)
                        .join(", ");
                      const addedDate = new Date(
                        item.added_at
                      ).toLocaleDateString();
                      return (
                        <TableRow key={track.id}>
                          <TableCell>{index + 1}</TableCell>
                          <TableCell className="font-medium">
                            <a
                              href={track.external_urls.spotify}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#1DB954] hover:text-[#1ed760]"
                            >
                              {track.name}
                            </a>
                          </TableCell>
                          <TableCell>{artists}</TableCell>
                          <TableCell>{track.album.name}</TableCell>
                          <TableCell>{addedDate}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            {previewResults.length > 0 && (
              <div className="mt-8">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-bold">Preview Playlists</h2>
                  <Button
                    onClick={applyAllChanges}
                    disabled={
                      applyingAll ||
                      previewResults.every(
                        (r) =>
                          r.tracksToAdd.length === 0 &&
                          r.tracksToRemove.length === 0
                      )
                    }
                    className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
                  >
                    {applyingAll ? "Applying..." : "Apply All Changes"}
                  </Button>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Month</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>To Add</TableHead>
                      <TableHead>To Remove</TableHead>
                      <TableHead>Details</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {previewResults.map((result) => (
                      <Fragment key={result.monthKey}>
                        <TableRow>
                          <TableCell className="font-medium">
                            {result.monthKey}
                            {result.duplicateWarning && (
                              <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
                                Duplicate name detected
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            {result.exists ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                                Exists
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                                Would Create
                              </span>
                            )}
                          </TableCell>
                          <TableCell>{result.tracksToAdd.length}</TableCell>
                          <TableCell>{result.tracksToRemove.length}</TableCell>
                          <TableCell>
                            {(result.tracksToAdd.length > 0 ||
                              result.tracksToRemove.length > 0) && (
                              <Button
                                onClick={() =>
                                  toggleMonthExpansion(result.monthKey)
                                }
                                variant="ghost"
                                size="sm"
                                className="text-[#1DB954] hover:text-[#1ed760]"
                              >
                                {expandedMonths.has(result.monthKey)
                                  ? "Hide"
                                  : "Show"}
                              </Button>
                            )}
                          </TableCell>
                          <TableCell>
                            {(result.tracksToAdd.length > 0 ||
                              result.tracksToRemove.length > 0) && (
                              <Button
                                onClick={() => applyPlaylistChanges(result)}
                                disabled={applyingMonths.has(result.monthKey)}
                                size="sm"
                                className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
                              >
                                {applyingMonths.has(result.monthKey)
                                  ? "Applying..."
                                  : "Apply Changes"}
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                        {expandedMonths.has(result.monthKey) && (
                          <TableRow>
                            <TableCell colSpan={6}>
                              <div className="space-y-4">
                                {result.tracksToAdd.length > 0 && (
                                  <div>
                                    <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                                      Tracks to Add ({result.tracksToAdd.length}
                                      )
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
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

