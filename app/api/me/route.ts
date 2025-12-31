import { NextResponse } from "next/server";
import { cookies } from "next/headers";

interface SpotifyUser {
  id: string;
  display_name: string;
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
