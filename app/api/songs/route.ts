import { NextRequest, NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/spotify-auth";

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
  let accessToken: string | null;
  try {
    accessToken = await getValidAccessToken(req);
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
            Authorization: `Bearer ${accessToken}`,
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
