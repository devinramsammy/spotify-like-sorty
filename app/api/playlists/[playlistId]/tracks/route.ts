import { NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/spotify-auth";

interface SpotifyPlaylistTrack {
  added_at: string;
  track: {
    id: string;
    name: string;
    artists: Array<{ name: string }>;
    album?: {
      name: string;
    };
    external_urls: {
      spotify: string;
    };
  } | null;
}

interface SpotifyPlaylistTracksResponse {
  items: SpotifyPlaylistTrack[];
  total: number;
  limit: number;
  offset: number;
  next: string | null;
}

async function fetchAllPlaylistTracks(
  accessToken: string,
  playlistId: string
): Promise<SpotifyPlaylistTrack[]> {
  const allTracks: SpotifyPlaylistTrack[] = [];
  let offset = 0;
  const limit = 100;
  let hasMore = true;

  while (hasMore) {
    const response = await fetch(
      `https://api.spotify.com/v1/playlists/${playlistId}/tracks?limit=${limit}&offset=${offset}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Failed to fetch playlist tracks: ${response.status} ${errorText}`
      );
    }

    const data: SpotifyPlaylistTracksResponse = await response.json();
    allTracks.push(...data.items);

    if (data.next) {
      offset += limit;
    } else {
      hasMore = false;
    }
  }

  return allTracks;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ playlistId: string }> }
) {
  try {
    let accessToken: string | null;
    try {
      accessToken = await getValidAccessToken(request);
    } catch (err) {
      return NextResponse.json(
        { error: "Session expired. Please sign in again." },
        {
          status: 401,
          headers: {
            "X-Logout-Required": "true",
          },
        }
      );
    }

    if (!accessToken) {
      return NextResponse.json(
        { error: "No access token found. Please sign in again." },
        {
          status: 401,
          headers: {
            "X-Logout-Required": "true",
          },
        }
      );
    }

    const { playlistId } = await params;
    const tracks = await fetchAllPlaylistTracks(accessToken, playlistId);

    const normalizedTracks = tracks
      .filter((item) => item.track !== null && item.track.id)
      .map((item) => ({
        id: item.track!.id,
        name: item.track!.name,
        artists: item.track!.artists.map((a) => a.name),
        album: item.track!.album?.name,
        external_urls: item.track!.external_urls,
      }));

    return NextResponse.json({
      tracks: normalizedTracks,
      total: normalizedTracks.length,
    });
  } catch (err) {
    console.error("Error fetching playlist tracks:", err);
    return NextResponse.json(
      { error: "Failed to fetch playlist tracks" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ playlistId: string }> }
) {
  try {
    let accessToken: string | null;
    try {
      accessToken = await getValidAccessToken(request);
    } catch (err) {
      return NextResponse.json(
        { error: "Session expired. Please sign in again." },
        {
          status: 401,
          headers: {
            "X-Logout-Required": "true",
          },
        }
      );
    }

    if (!accessToken) {
      return NextResponse.json(
        { error: "No access token found. Please sign in again." },
        {
          status: 401,
          headers: {
            "X-Logout-Required": "true",
          },
        }
      );
    }

    const { playlistId } = await params;
    const body = await request.json();
    const { trackIds } = body;

    if (!trackIds || !Array.isArray(trackIds) || trackIds.length === 0) {
      return NextResponse.json(
        { error: "trackIds array is required" },
        { status: 400 }
      );
    }

    // Spotify API allows adding up to 100 tracks at a time
    const batchSize = 100;
    const results = [];

    for (let i = 0; i < trackIds.length; i += batchSize) {
      const batch = trackIds.slice(i, i + batchSize);
      const uris = batch.map((id: string) => `spotify:track:${id}`);

      const response = await fetch(
        `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            uris,
          }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to add tracks: ${response.status} ${errorText}`
        );
      }

      const data = await response.json();
      results.push(data);
    }

    return NextResponse.json({
      success: true,
      added: trackIds.length,
      results,
    });
  } catch (err) {
    console.error("Error adding tracks to playlist:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to add tracks to playlist",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ playlistId: string }> }
) {
  try {
    let accessToken: string | null;
    try {
      accessToken = await getValidAccessToken(request);
    } catch (err) {
      return NextResponse.json(
        { error: "Session expired. Please sign in again." },
        {
          status: 401,
          headers: {
            "X-Logout-Required": "true",
          },
        }
      );
    }

    if (!accessToken) {
      return NextResponse.json(
        { error: "No access token found. Please sign in again." },
        {
          status: 401,
          headers: {
            "X-Logout-Required": "true",
          },
        }
      );
    }

    const { playlistId } = await params;
    const body = await request.json();
    const { trackIds } = body;

    if (!trackIds || !Array.isArray(trackIds) || trackIds.length === 0) {
      return NextResponse.json(
        { error: "trackIds array is required" },
        { status: 400 }
      );
    }

    // Spotify API allows removing up to 100 tracks at a time
    const batchSize = 100;
    const results = [];

    for (let i = 0; i < trackIds.length; i += batchSize) {
      const batch = trackIds.slice(i, i + batchSize);
      const tracks = batch.map((id: string) => ({
        uri: `spotify:track:${id}`,
      }));

      const response = await fetch(
        `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            tracks,
          }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to remove tracks: ${response.status} ${errorText}`
        );
      }

      const data = await response.json();
      results.push(data);
    }

    return NextResponse.json({
      success: true,
      removed: trackIds.length,
      results,
    });
  } catch (err) {
    console.error("Error removing tracks from playlist:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to remove tracks from playlist",
      },
      { status: 500 }
    );
  }
}
