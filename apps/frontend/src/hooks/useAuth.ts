// Auth Hook
import { useCallback } from 'react';
import { useAuthStore } from '../store/authStore';

export function useAuth() {
  const {
    user,
    tokens,
    isAuthenticated,
    isLoading,
    error,
    isGuest,
    login,
    register,
    guestLogin,
    googleLogin,
    logout,
    initializeAuth,
    refreshToken,
    updateProfile,
    clearError,
  } = useAuthStore();

  const handleLogin = useCallback(async (email: string, password: string) => {
    await login(email, password);
  }, [login]);

  const handleRegister = useCallback(async (username: string, email: string, password: string) => {
    await register(username, email, password);
  }, [register]);

  const handleGuestLogin = useCallback(async (username: string) => {
    await guestLogin(username);
  }, [guestLogin]);

  const handleGoogleLogin = useCallback(async (name: string, email: string) => {
    await googleLogin(name, email);
  }, [googleLogin]);

  const handleLogout = useCallback(() => {
    logout();
  }, [logout]);

  const handleUpdateProfile = useCallback(async (data: Partial<NonNullable<typeof user>>) => {
    await updateProfile(data);
  }, [updateProfile]);

  return {
    user,
    tokens,
    isAuthenticated,
    isLoading,
    error,
    isGuest,
    login: handleLogin,
    register: handleRegister,
    guestLogin: handleGuestLogin,
    googleLogin: handleGoogleLogin,
    logout: handleLogout,
    initializeAuth,
    refreshToken,
    updateProfile: handleUpdateProfile,
    clearError,
  };
}