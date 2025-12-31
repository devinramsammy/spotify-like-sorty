import { NextResponse } from "next/server";
import { cookies } from "next/headers";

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

interface SpotifyPlaylistsResponse {
  items: SpotifyPlaylist[];
  total: number;
  limit: number;
  offset: number;
  next: string | null;
}

async function fetchAllPlaylists(
  accessToken: string
): Promise<SpotifyPlaylist[]> {
  const allPlaylists: SpotifyPlaylist[] = [];
  let offset = 0;
  const limit = 50;
  let hasMore = true;

  while (hasMore) {
    const response = await fetch(
      `https://api.spotify.com/v1/me/playlists?limit=${limit}&offset=${offset}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Failed to fetch playlists: ${response.status} ${errorText}`
      );
    }

    const data: SpotifyPlaylistsResponse = await response.json();
    allPlaylists.push(...data.items);

    if (data.next) {
      offset += limit;
    } else {
      hasMore = false;
    }
  }

  return allPlaylists;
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

    const playlists = await fetchAllPlaylists(accessToken);

    return NextResponse.json({
      playlists,
      total: playlists.length,
    });
  } catch (err) {
    console.error("Error fetching playlists:", err);
    return NextResponse.json(
      { error: "Failed to fetch playlists" },
      { status: 500 }
    );
  }
}
