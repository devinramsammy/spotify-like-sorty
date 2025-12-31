import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SpotifyStore {
  accessToken: string | null;
  setAccessToken: (token: string | null) => void;
  clearToken: () => void;
}

export const useSpotifyStore = create<SpotifyStore>()(
  persist(
    (set) => ({
      accessToken: null,
      setAccessToken: (token: string | null) => set({ accessToken: token }),
      clearToken: () => set({ accessToken: null }),
    }),
    {
      name: "spotify-token-storage",
    }
  )
);
