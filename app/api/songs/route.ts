import { NextResponse } from "next/server";
import { cookies } from "next/headers";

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

interface SpotifyTracksResponse {
  items: SpotifyTrack[];
  total: number;
  limit: number;
  offset: number;
  next: string | null;
}

async function fetchAllSavedTracks(
  accessToken: string
): Promise<SpotifyTrack[]> {
  const allTracks: SpotifyTrack[] = [];
  let offset = 0;
  const limit = 50;
  let hasMore = true;

  while (hasMore) {
    const response = await fetch(
      `https://api.spotify.com/v1/me/tracks?limit=${limit}&offset=${offset}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Failed to fetch tracks: ${response.status} ${errorText}`
      );
    }

    const data: SpotifyTracksResponse = await response.json();
    allTracks.push(...data.items);

    if (data.next) {
      offset += limit;
    } else {
      hasMore = false;
    }
  }

  return allTracks;
}

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    let accessToken: string | undefined;

    if (authHeader?.startsWith("Bearer ")) {
      accessToken = authHeader.substring(7);
    } else {
      const cookieStore = await cookies();
      accessToken = cookieStore.get("spotify_access_token")?.value;
    }

    if (!accessToken) {
      return NextResponse.json(
        { error: "No access token found. Please sign in again." },
        { status: 401 }
      );
    }

    const savedTracks = await fetchAllSavedTracks(accessToken);

    return NextResponse.json({
      tracks: savedTracks,
      total: savedTracks.length,
    });
  } catch (err) {
    console.error("Error fetching songs:", err);
    return NextResponse.json(
      { error: "Failed to fetch liked songs" },
      { status: 500 }
    );
  }
}
