import api, { tokenStore } from "./api";

interface SignupData {
  email: string;
  username: string;
  password: string;
}

interface LoginResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

interface User {
  id: string;
  email: string;
  username: string;
  profile_photo_url: string | null;
  created_at: string;
}

export const authService = {
  signup: async (data: SignupData): Promise<User> => {
    const response = await api.post("/auth/signup", data);
    return response.data;
  },

  login: async (username: string, password: string): Promise<LoginResponse> => {
    const formData = new URLSearchParams();
    formData.append("username", username);
    formData.append("password", password);

    const response = await api.post("/auth/login", formData.toString(), {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });

    // Save tokens
    await tokenStore.setItem("access_token", response.data.access_token);
    await tokenStore.setItem("refresh_token", response.data.refresh_token);

    return response.data;
  },

  getMe: async (): Promise<User> => {
    const response = await api.get("/auth/me");
    return response.data;
  },

  uploadProfilePhoto: async (imageUri: string): Promise<User> => {
    const formData = new FormData();
    const filename = imageUri.split("/").pop() || "photo.jpg";
    const match = /\.(\w+)$/.exec(filename);
    const ext = match ? match[1].toLowerCase() : "jpg";

    // Normalize MIME type
    const mimeMap: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      heic: "image/heic",
      heif: "image/heif",
      webp: "image/webp",
    };
    const type = mimeMap[ext] || "image/jpeg";

    formData.append("photo", {
      uri: imageUri,
      name: filename,
      type,
    } as any);

    const response = await api.put("/auth/profile-photo", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
  },

  logout: async (): Promise<void> => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Ignore errors on logout
    }
    await tokenStore.deleteItem("access_token");
    await tokenStore.deleteItem("refresh_token");
  },
};
