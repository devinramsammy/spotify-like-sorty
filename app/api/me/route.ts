import { NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/spotify-auth";

interface SpotifyUser {
  id: string;
  display_name: string;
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

    const response = await fetch("https://api.spotify.com/v1/me", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to fetch user: ${response.status} ${errorText}`);
    }

    const user: SpotifyUser = await response.json();

    return NextResponse.json({
      id: user.id,
      display_name: user.display_name,
    });
  } catch (err) {
    console.error("Error fetching user:", err);
    return NextResponse.json(
      { error: "Failed to fetch user" },
      { status: 500 }
    );
  }
}
