import { NextResponse } from "next/server";
import { cookies } from "next/headers";

async function getAccessToken(request: Request): Promise<string | null> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.substring(7);
  }
  const cookieStore = await cookies();
  return cookieStore.get("spotify_access_token")?.value || null;
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ playlistId: string }> }
) {
  try {
    const accessToken = await getAccessToken(request);

    if (!accessToken) {
      return NextResponse.json(
        { error: "No access token found. Please sign in again." },
        { status: 401 }
      );
    }

    const { playlistId } = await params;

    const response = await fetch(
      `https://api.spotify.com/v1/playlists/${playlistId}/followers`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Failed to delete playlist: ${response.status} ${errorText}`
      );
    }

    return NextResponse.json({
      success: true,
    });
  } catch (err) {
    console.error("Error deleting playlist:", err);
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to delete playlist",
      },
      { status: 500 }
    );
  }
}
