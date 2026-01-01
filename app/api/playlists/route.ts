import { NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/spotify-auth";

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

export async function POST(request: Request) {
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

    const body = await request.json();
    const { name, description, public: isPublic } = body;

    if (!name) {
      return NextResponse.json(
        { error: "Playlist name is required" },
        { status: 400 }
      );
    }

    const meResponse = await fetch("https://api.spotify.com/v1/me", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!meResponse.ok) {
      const errorText = await meResponse.text();
      throw new Error(
        `Failed to fetch user: ${meResponse.status} ${errorText}`
      );
    }

    const meData = await meResponse.json();
    const userId = meData.id;

    const createResponse = await fetch(
      `https://api.spotify.com/v1/users/${userId}/playlists`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          description: description || "",
          public: isPublic ?? false,
        }),
      }
    );

    if (!createResponse.ok) {
      const errorText = await createResponse.text();
      throw new Error(
        `Failed to create playlist: ${createResponse.status} ${errorText}`
      );
    }

    const playlist = await createResponse.json();

    return NextResponse.json({
      playlist,
    });
  } catch (err) {
    console.error("Error creating playlist:", err);
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to create playlist",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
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

    const meResponse = await fetch("https://api.spotify.com/v1/me", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!meResponse.ok) {
      const errorText = await meResponse.text();
      throw new Error(
        `Failed to fetch user: ${meResponse.status} ${errorText}`
      );
    }

    const meData = await meResponse.json();
    const userId = meData.id;

    const playlists = await fetchAllPlaylists(accessToken);
    const ownedPlaylists = playlists.filter((p) => p.owner.id === userId);

    const deletedPlaylists: string[] = [];
    const errors: string[] = [];

    for (const playlist of ownedPlaylists) {
      try {
        const deleteResponse = await fetch(
          `https://api.spotify.com/v1/playlists/${playlist.id}/followers`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          }
        );

        if (deleteResponse.ok) {
          deletedPlaylists.push(playlist.id);
        } else {
          const errorText = await deleteResponse.text();
          errors.push(`Failed to delete ${playlist.name}: ${errorText}`);
        }
      } catch (err) {
        errors.push(
          `Failed to delete ${playlist.name}: ${
            err instanceof Error ? err.message : "Unknown error"
          }`
        );
      }
    }

    return NextResponse.json({
      success: true,
      deleted: deletedPlaylists.length,
      total: ownedPlaylists.length,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    console.error("Error deleting all playlists:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to delete all playlists",
      },
      { status: 500 }
    );
  }
}
