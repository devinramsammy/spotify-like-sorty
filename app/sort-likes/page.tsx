"use client";

import { Fragment, useEffect, useState } from "react";
import { useSpotifyStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { handleAuthError, logout } from "@/lib/auth-utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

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

  const previewPlaylists = async () => {
    if (!accessToken) {
      toast.error("No access token found. Please sign in again.");
      setError("No access token found. Please sign in again.");
      return;
    }

    setPreviewLoading(true);
    setError(null);
    setPreviewResults([]);

    try {
      const [playlistsResponse, meResponse, songsResponse] = await Promise.all([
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
        fetch("/api/songs", {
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
      if (!songsResponse.ok) {
        const loggedOut = await handleAuthError(songsResponse);
        if (loggedOut) return;
        const data = await songsResponse.json();
        throw new Error(data.error || "Failed to fetch liked songs");
      }

      const [playlistsData, meData, songsData] = await Promise.all([
        playlistsResponse.json(),
        meResponse.json(),
        songsResponse.json(),
      ]);

      const allPlaylists = playlistsData.playlists;
      const userId: string = meData.id;
      const songs: SpotifyTrack[] = songsData.items || [];

      const ownedPlaylists = allPlaylists.filter(
        (p: { owner: { id: string } }) => p.owner.id === userId
      );

      const songsByMonth = new Map<string, SpotifyTrack[]>();
      for (const song of songs) {
        const date = new Date(song.added_at);
        const key = getMonthKey(date);
        if (!songsByMonth.has(key)) {
          songsByMonth.set(key, []);
        }
        songsByMonth.get(key)!.push(song);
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

      const monthData: Array<{
        monthKey: string;
        normalizedMonthTracks: NormalizedTrack[];
        monthTrackIds: Set<string>;
        playlist: SpotifyPlaylist | null;
        duplicateWarning: boolean;
      }> = [];

      for (const [monthKey, monthSongs] of songsByMonth.entries()) {
        const normalizedMonthTracks = monthSongs
          .filter((s) => s.track?.id)
          .map(normalizeTrack);
        const monthTrackIds = new Set(normalizedMonthTracks.map((t) => t.id));

        const matchingPlaylists = playlistNameMap.get(monthKey) || [];
        const playlist = matchingPlaylists[0] || null;
        const duplicateWarning = matchingPlaylists.length > 1;

        monthData.push({
          monthKey,
          normalizedMonthTracks,
          monthTrackIds,
          playlist,
          duplicateWarning,
        });
      }

      const playlistTracksMap = new Map<string, NormalizedTrack[]>();
      const playlistFetchPromises = monthData
        .filter(
          (md): md is (typeof monthData)[0] & { playlist: SpotifyPlaylist } =>
            md.playlist !== null
        )
        .map(async ({ playlist }) => {
          const tracksResponse = await fetch(
            `/api/playlists/${playlist.id}/tracks`,
            {
              headers: {
                Authorization: `Bearer ${accessToken}`,
              },
            }
          );

          if (!tracksResponse.ok) {
            const loggedOut = await handleAuthError(tracksResponse);
            if (loggedOut) {
              return { playlistId: playlist.id, tracks: null };
            }
            console.error(`Failed to fetch tracks for playlist ${playlist.id}`);
            return { playlistId: playlist.id, tracks: null };
          }

          const tracksData = await tracksResponse.json();
          return {
            playlistId: playlist.id,
            tracks: tracksData.tracks,
          };
        });

      const playlistTracksResults = await Promise.all(playlistFetchPromises);
      for (const result of playlistTracksResults) {
        if (result.tracks !== null) {
          playlistTracksMap.set(result.playlistId, result.tracks);
        }
      }

      for (const {
        monthKey,
        normalizedMonthTracks,
        monthTrackIds,
        playlist,
        duplicateWarning,
      } of monthData) {
        if (playlist) {
          const playlistTracks = playlistTracksMap.get(playlist.id) || [];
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
      toast.success(
        `Found ${results.length} month${
          results.length !== 1 ? "s" : ""
        } of liked songs`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to preview playlists";
      toast.error(message);
      setError(message);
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
      toast.error("No access token found. Please sign in again.");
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
          const loggedOut = await handleAuthError(createResponse);
          if (loggedOut) return;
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
          const loggedOut = await handleAuthError(removeResponse);
          if (loggedOut) return;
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
          const loggedOut = await handleAuthError(addResponse);
          if (loggedOut) return;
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
      const addedCount = result.tracksToAdd.length;
      const removedCount = result.tracksToRemove.length;
      const changes = [];
      if (addedCount > 0) changes.push(`${addedCount} added`);
      if (removedCount > 0) changes.push(`${removedCount} removed`);
      toast.success(
        `Updated ${result.monthKey}${
          changes.length > 0 ? ` (${changes.join(", ")})` : ""
        }`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to apply changes";
      toast.error(message);
      setError(message);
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
      toast.error("No access token found. Please sign in again.");
      setError("No access token found. Please sign in again.");
      return;
    }

    const resultsToApply = previewResults.filter(
      (r) => r.tracksToAdd.length > 0 || r.tracksToRemove.length > 0
    );

    if (resultsToApply.length === 0) {
      toast.info("No changes to apply");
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
      toast.success(
        `Successfully updated ${sortedResults.length} playlist${
          sortedResults.length !== 1 ? "s" : ""
        }`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to apply all changes";
      toast.error(message);
      setError(message);
      console.error("Error applying all changes:", err);
    } finally {
      setApplyingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {!accessToken ? (
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
          <h2 className="text-2xl font-bold mb-4">Please Sign In</h2>
          <p className="text-muted-foreground mb-6">
            You need to be signed in to Spotify to sort your likes.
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

          {previewLoading && (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground mb-4" />
              <p className="text-muted-foreground">Analyzing your library...</p>
            </div>
          )}

          {previewResults.length === 0 && !previewLoading && (
            <div className="text-center py-10">
              <p className="text-muted-foreground">
                No liked songs analyzed yet.
              </p>
              <Button onClick={previewPlaylists} variant="link">
                Analyze Library
              </Button>
            </div>
          )}

          {previewResults.length > 0 && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="space-y-1">
                  <CardTitle>Analysis Results</CardTitle>
                  <CardDescription>
                    Review changes before applying them to your Spotify account.
                  </CardDescription>
                </div>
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
                  variant="default"
                  className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
                >
                  {applyingAll ? "Applying..." : "Apply All Changes"}
                </Button>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Month</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>To Add</TableHead>
                        <TableHead>To Remove</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {previewResults.map((result) => (
                        <Fragment key={result.monthKey}>
                          <TableRow>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                {result.monthKey}
                                {result.duplicateWarning && (
                                  <Badge
                                    variant="destructive"
                                    className="text-xs"
                                  >
                                    Duplicate
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              {result.exists ? (
                                <Badge
                                  variant="outline"
                                  className="bg-green-500/10 text-green-500 border-green-500/20"
                                >
                                  Exists
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="bg-blue-500/10 text-blue-500 border-blue-500/20"
                                >
                                  New
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>{result.tracksToAdd.length}</TableCell>
                            <TableCell>
                              {result.tracksToRemove.length}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                {(result.tracksToAdd.length > 0 ||
                                  result.tracksToRemove.length > 0) && (
                                  <>
                                    <Button
                                      onClick={() =>
                                        toggleMonthExpansion(result.monthKey)
                                      }
                                      variant="ghost"
                                      size="sm"
                                    >
                                      {expandedMonths.has(result.monthKey)
                                        ? "Hide Details"
                                        : "View Details"}
                                    </Button>
                                    <Button
                                      onClick={() =>
                                        applyPlaylistChanges(result)
                                      }
                                      disabled={applyingMonths.has(
                                        result.monthKey
                                      )}
                                      size="sm"
                                      variant="secondary"
                                    >
                                      {applyingMonths.has(result.monthKey)
                                        ? "Applying..."
                                        : "Apply"}
                                    </Button>
                                  </>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                          {expandedMonths.has(result.monthKey) && (
                            <TableRow>
                              <TableCell
                                colSpan={5}
                                className="bg-muted/50 p-4"
                              >
                                <div className="grid gap-4 md:grid-cols-2">
                                  {result.tracksToAdd.length > 0 && (
                                    <div className="space-y-2">
                                      <h4 className="font-semibold text-sm flex items-center gap-2">
                                        <Badge
                                          variant="default"
                                          className="w-5 h-5 rounded-full p-0 flex items-center justify-center text-xs"
                                        >
                                          +
                                        </Badge>
                                        Tracks to Add
                                      </h4>
                                      <ul className="space-y-1 text-sm text-muted-foreground pl-7">
                                        {result.tracksToAdd.map((track) => (
                                          <li
                                            key={track.id}
                                            className="line-clamp-1"
                                          >
                                            <a
                                              href={track.external_urls.spotify}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="hover:text-primary hover:underline"
                                            >
                                              {track.name}
                                            </a>
                                            <span className="opacity-70">
                                              {" "}
                                              - {track.artists.join(", ")}
                                            </span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {result.tracksToRemove.length > 0 && (
                                    <div className="space-y-2">
                                      <h4 className="font-semibold text-sm flex items-center gap-2">
                                        <Badge
                                          variant="destructive"
                                          className="w-5 h-5 rounded-full p-0 flex items-center justify-center text-xs"
                                        >
                                          -
                                        </Badge>
                                        Tracks to Remove
                                      </h4>
                                      <ul className="space-y-1 text-sm text-muted-foreground pl-7">
                                        {result.tracksToRemove.map((track) => (
                                          <li
                                            key={track.id}
                                            className="line-clamp-1"
                                          >
                                            <a
                                              href={track.external_urls.spotify}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="hover:text-primary hover:underline"
                                            >
                                              {track.name}
                                            </a>
                                            <span className="opacity-70">
                                              {" "}
                                              - {track.artists.join(", ")}
                                            </span>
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
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
