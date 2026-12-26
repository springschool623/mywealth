import type {
  AuthResponseDto,
  AuthUserDto,
  LoginRequest,
  LogoutResponseDto,
  RegisterRequest,
  UpdateUserSettingsRequest,
  UserSettingsDto,
} from '@mywealth/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useTheme } from '@/app/theme-provider';
import { ApiClientError, apiFetch } from '@/lib/api-client';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: AuthUserDto | null;
  status: AuthStatus;
  login: (input: LoginRequest) => Promise<void>;
  register: (input: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
  updateSettings: (input: UpdateUserSettingsRequest) => Promise<UserSettingsDto>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { setTheme } = useTheme();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  const applyAuthenticatedUser = useCallback(
    (nextUser: AuthUserDto) => {
      setUser(nextUser);
      setStatus('authenticated');
      setTheme(nextUser.settings.theme);
    },
    [setTheme],
  );

  const loadSession = useCallback(async () => {
    setStatus('loading');
    try {
      const me = await apiFetch<AuthUserDto>('/auth/me');
      applyAuthenticatedUser(me);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        try {
          const refreshed = await apiFetch<AuthResponseDto>('/auth/refresh', {
            method: 'POST',
          });
          applyAuthenticatedUser(refreshed.user);
          return;
        } catch {
          // Fall through to unauthenticated state
        }
      }
      setUser(null);
      setStatus('unauthenticated');
    }
  }, [applyAuthenticatedUser]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const login = useCallback(
    async (input: LoginRequest) => {
      const response = await apiFetch<AuthResponseDto>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      applyAuthenticatedUser(response.user);
    },
    [applyAuthenticatedUser],
  );

  const register = useCallback(
    async (input: RegisterRequest) => {
      const response = await apiFetch<AuthResponseDto>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      applyAuthenticatedUser(response.user);
    },
    [applyAuthenticatedUser],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch<LogoutResponseDto>('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setStatus('unauthenticated');
    }
  }, []);

  const updateSettings = useCallback(
    async (input: UpdateUserSettingsRequest): Promise<UserSettingsDto> => {
      const updated = await apiFetch<UserSettingsDto>('/users/settings', {
        method: 'PATCH',
        body: JSON.stringify(input),
      });
      setUser((prev) => (prev ? { ...prev, settings: updated } : prev));
      setTheme(updated.theme);
      return updated;
    },
    [setTheme],
  );

  return (
    <AuthContext.Provider value={{ user, status, login, register, logout, updateSettings }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
