import { NextRequest, NextResponse } from "next/server";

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

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return NextResponse.json(
      { error: "No authorization header" },
      { status: 401 }
    );
  }

  const limit = 50;
  let offset = 0;
  const allTracks: SpotifyTrack[] = [];
  let keepFetching = true;

  try {
    while (keepFetching) {
      const response = await fetch(
        `https://api.spotify.com/v1/me/tracks?limit=${limit}&offset=${offset}`,
        {
          headers: {
            Authorization: authHeader,
          },
        }
      );

      if (!response.ok) {
        const error = await response.json();
        return NextResponse.json(
          { error: error.error?.message || "Failed to fetch liked songs" },
          { status: response.status }
        );
      }

      const data: SpotifyTracksResponse = await response.json();
      allTracks.push(...data.items);

      if (data.next) {
        offset += limit;
      } else {
        keepFetching = false;
      }
    }

    return NextResponse.json({ items: allTracks });
  } catch (error) {
    console.error("Error fetching liked songs:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
