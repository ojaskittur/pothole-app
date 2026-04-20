import { create } from "zustand";
import { tokenStore } from "../services/api";

interface User {
  id: string;
  email: string;
  username: string;
  profile_photo_url: string | null;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  setUser: (user) => set({ user, isLoading: false }),
  logout: async () => {
    await tokenStore.deleteItem("access_token");
    await tokenStore.deleteItem("refresh_token");
    set({ user: null });
  },
}));
