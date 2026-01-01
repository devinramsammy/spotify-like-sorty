# Spotify Like Sorty

Sorts your Spotify liked songs into named playlists.

- Uses refresh token logic with Spotify API after sign in
- Creates playlists if they don't exist, otherwise updates them

Built with Next.js, shadcn/ui, and Spotify API.

Won't deploy this so heres the setup to run locally.

## Setup

### 1. Create a Spotify App

1. Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
2. Click "Create app"
3. Fill in the app details:
   - App name: Choose any name
   - App description: Optional
   - Redirect URI: `http://localhost:3000/api/auth/spotify/callback` (for local development)
   - Website: Optional
   - Developer Terms: Accept the terms
4. Click "Save"

### 2. Configure Your Spotify App

1. In your app's settings, copy the **Client ID**
2. Add support for **Web API SDK** in the dashboard:
   - Go to your app settings
   - Under "App capabilities", ensure "Web API" is enabled
   - Save changes

### 3. Set Environment Variables

Create a `.env` file in the root directory:

```env
SPOTIFY_CLIENT_ID=your_client_id_here
SPOTIFY_REDIRECT_URI=http://127.0.0.1:3000/api/auth/spotify/callback
```

Replace `your_client_id_here` with your actual Client ID from the Spotify dashboard.

### 4. Run the Application

```bash
pnpm dev
```

The app will be available at `http://127.0.0.1:3000`.
