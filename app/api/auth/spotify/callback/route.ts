import { NextResponse } from "next/server";
import { cookies } from "next/headers";

interface SpotifyTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
}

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
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    console.error("Spotify authorization error:", error);
    return NextResponse.redirect(new URL("/?error=auth_failed", request.url));
  }

  if (!code || !state) {
    return NextResponse.json(
      { error: "Missing code or state parameter" },
      { status: 400 }
    );
  }

  const cookieStore = await cookies();
  const storedVerifier = cookieStore.get("spotify_pkce_verifier")?.value;
  const storedState = cookieStore.get("spotify_oauth_state")?.value;

  if (!storedVerifier || !storedState) {
    return NextResponse.json(
      { error: "Missing PKCE verifier or state in cookies" },
      { status: 400 }
    );
  }

  if (state !== storedState) {
    return NextResponse.json(
      { error: "Invalid state parameter" },
      { status: 400 }
    );
  }

  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;
  const clientId = process.env.SPOTIFY_CLIENT_ID;

  if (!redirectUri || !clientId) {
    return NextResponse.json(
      {
        error:
          "Missing SPOTIFY_REDIRECT_URI or SPOTIFY_CLIENT_ID environment variables",
      },
      { status: 500 }
    );
  }

  try {
    const tokenResponse = await fetch(
      "https://accounts.spotify.com/api/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: code,
          redirect_uri: redirectUri,
          client_id: clientId,
          code_verifier: storedVerifier,
        }),
      }
    );

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error("Token exchange failed:", errorText);
      return NextResponse.json(
        { error: "Failed to exchange authorization code for token" },
        { status: 500 }
      );
    }

    const tokenData: SpotifyTokenResponse = await tokenResponse.json();
    const accessToken = tokenData.access_token;

    const savedTracks = await fetchAllSavedTracks(accessToken);

    console.log(`Total liked songs: ${savedTracks.length}`);
    savedTracks.forEach((item, index) => {
      const track = item.track;
      const artists = track.artists.map((a) => a.name).join(", ");
      console.log(
        `${index + 1}. "${track.name}" by ${artists} - ${track.album.name}`
      );
    });

    cookieStore.delete("spotify_pkce_verifier");
    cookieStore.delete("spotify_oauth_state");

    return NextResponse.redirect(new URL("/?success=true", request.url));
  } catch (err) {
    console.error("Error in callback:", err);
    return NextResponse.json(
      { error: "Internal server error during authentication" },
      { status: 500 }
    );
  }
}
