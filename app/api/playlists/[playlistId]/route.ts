import { NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/spotify-auth";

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
