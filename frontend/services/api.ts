import axios from "axios";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const BASE_URL = "http://localhost:8000";

const api = axios.create({ baseURL: BASE_URL });

// Web-safe token storage (SecureStore doesn't work on web)
const tokenStore = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === "web") {
      return localStorage.getItem(key);
    }
    return SecureStore.getItemAsync(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === "web") {
      localStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  deleteItem: async (key: string): Promise<void> => {
    if (Platform.OS === "web") {
      localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};

export { tokenStore };

// Attach token to every request
api.interceptors.request.use(async (config) => {
  const token = await tokenStore.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-refresh on 401 (skip retry for file uploads since FormData streams can't be replayed)
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      const refresh = await tokenStore.getItem("refresh_token");
      if (refresh) {
        try {
          const { data } = await axios.post(`${BASE_URL}/auth/refresh`, {
            refresh_token: refresh,
          });
          await tokenStore.setItem("access_token", data.access_token);

          // Don't retry multipart uploads — the file stream is consumed
          const isFileUpload =
            originalRequest.headers?.["Content-Type"] === "multipart/form-data";
          if (isFileUpload) {
            return Promise.reject(error);
          }

          originalRequest.headers.Authorization = `Bearer ${data.access_token}`;
          return api(originalRequest);
        } catch {
          await tokenStore.deleteItem("access_token");
          await tokenStore.deleteItem("refresh_token");
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;
