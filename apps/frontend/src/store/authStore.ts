import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { User, AuthTokens } from '@greedstreet/shared';
import { createUUID } from '@greedstreet/shared';
import { api } from '../services/api';

interface AuthState {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  isGuest: boolean;

  // Actions
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  guestLogin: (username: string) => Promise<void>;
  googleLogin: (name: string, email: string) => Promise<void>;
  logout: () => void;
  initializeAuth: () => Promise<void>;
  refreshToken: () => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
  clearError: () => void;
}

const STORAGE_KEY = 'monopoly-auth'; // Retained so existing local auth sessions remain readable.

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      tokens: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      isGuest: false,

      login: async (email: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const response = await api.post<{ user: User; tokens: AuthTokens }>('/auth/login', { email, password });
          set({
            user: response.user,
            tokens: response.tokens,
            isAuthenticated: true,
            isLoading: false,
          });
          api.setAuthToken(response.tokens.accessToken);
        } catch (error: any) {
          set({ error: error.message || 'Login failed', isLoading: false });
          throw error;
        }
      },

      register: async (username: string, email: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const response = await api.post<{ user: User; tokens: AuthTokens }>('/auth/register', { username, email, password });
          set({
            user: response.user,
            tokens: response.tokens,
            isAuthenticated: true,
            isLoading: false,
            isGuest: false,
          });
          api.setAuthToken(response.tokens.accessToken);
        } catch (error: any) {
          set({ error: error.message || 'Registration failed', isLoading: false });
          throw error;
        }
      },

      guestLogin: async (username: string) => {
        set({ isLoading: true, error: null });
        try {
          // Create a temporary guest user
          const guestUser: User = {
            id: createUUID(),
            email: `guest-${Date.now()}@guest.local`,
            username: username.trim() || `Guest-${Math.random().toString(36).substring(2, 8)}`,
            passwordHash: '',
            avatarUrl: undefined,
            rating: 1000,
            ratingDeviation: 350,
            volatility: 0.06,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };

          // Create mock tokens for guest
          const guestTokens: AuthTokens = {
            accessToken: `guest-${createUUID()}`,
            refreshToken: `guest-refresh-${createUUID()}`,
            expiresIn: 3600,
          };

          set({
            user: guestUser,
            tokens: guestTokens,
            isAuthenticated: true,
            isLoading: false,
            isGuest: true,
          });
          if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem('greedstreet_player_name', guestUser.username);
          }
          api.setAuthToken(guestTokens.accessToken);
        } catch (error: any) {
          set({ error: error.message || 'Guest login failed', isLoading: false });
          throw error;
        }
      },

      googleLogin: async (name: string, email: string) => {
        set({ isLoading: true, error: null });
        const cleanName = name.trim() || email.split('@')[0] || 'Google Player';
        const cleanEmail = email.trim() || `${cleanName.toLowerCase().replace(/\s+/g, '.')}@gmail.com`;
        const googleUser: User = {
          id: createUUID(),
          email: cleanEmail,
          username: cleanName,
          passwordHash: '',
          avatarUrl: undefined,
          rating: 1200,
          ratingDeviation: 300,
          volatility: 0.06,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        const tokens: AuthTokens = {
          accessToken: `google-${createUUID()}`,
          refreshToken: `google-refresh-${createUUID()}`,
          expiresIn: 3600,
        };
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
          localStorage.setItem('greedstreet_player_name', cleanName);
        }
        set({
          user: googleUser,
          tokens,
          isAuthenticated: true,
          isLoading: false,
          isGuest: false,
        });
      },

      logout: () => {
        set({ user: null, tokens: null, isAuthenticated: false, isGuest: false });
        api.setAuthToken(null);
      },

      initializeAuth: async () => {
        const stored = get();
        if (stored.tokens?.accessToken) {
          api.setAuthToken(stored.tokens.accessToken);
          
          // For guest users, don't try to validate with backend
          if (stored.isGuest) {
            set({ user: stored.user, isAuthenticated: true, isGuest: true });
            return;
          }
          
          try {
            const user = await api.get<User>('/auth/me');
            set({ user, isAuthenticated: true, isGuest: false });
          } catch {
            // Token expired, try refresh
            try {
              await get().refreshToken();
              const user = await api.get<User>('/auth/me');
              set({ user, isAuthenticated: true, isGuest: false });
            } catch {
              get().logout();
            }
          }
        }
      },

      refreshToken: async () => {
        const { tokens } = get();
        if (!tokens?.refreshToken) throw new Error('No refresh token');

        try {
          const response = await api.post<AuthTokens>('/auth/refresh', { refreshToken: tokens.refreshToken });
          set({ tokens: response });
          api.setAuthToken(response.accessToken);
        } catch {
          get().logout();
          throw new Error('Session expired');
        }
      },

      updateProfile: async (data: Partial<User>) => {
        set({ isLoading: true, error: null });
        const currentUser = get().user;
        if (get().isGuest || !get().tokens?.accessToken || get().tokens?.accessToken?.startsWith('guest-') || get().tokens?.accessToken?.startsWith('google-')) {
          const updatedUser = currentUser
            ? { ...currentUser, ...data, updatedAt: Date.now() }
            : null;
          if (updatedUser?.username && typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem('greedstreet_player_name', updatedUser.username);
          }
          set({ user: updatedUser, isLoading: false });
          return;
        }
        try {
          const user = await api.patch<User>('/users/me', data);
          if (user.username && typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem('greedstreet_player_name', user.username);
          }
          set({ user, isLoading: false });
        } catch (error: any) {
          set({ error: error.message || 'Update failed', isLoading: false });
          throw error;
        }
      },

      clearError: () => set({ error: null }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
          return localStorage;
        }
        const mem: Record<string, string> = {};
        return {
          getItem: (k: string) => mem[k] ?? null,
          setItem: (k: string, v: string) => {
            mem[k] = v;
          },
          removeItem: (k: string) => {
            delete mem[k];
          },
        };
      }),
      partialize: (state) => ({
        user: state.user,
        tokens: state.tokens,
        isAuthenticated: state.isAuthenticated,
        isGuest: state.isGuest,
      }),
    }
  )
);