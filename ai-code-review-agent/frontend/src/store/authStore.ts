import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Credentials, LLMProvider } from '../types';

interface AuthState {
  credentials: Credentials | null;
  isAuthenticated: boolean;
  setCredentials: (creds: Credentials) => void;
  clearCredentials: () => void;
  hasCredentials: () => boolean;
  getLLMKey: (provider: LLMProvider) => string | undefined;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      credentials: null,
      isAuthenticated: false,

      setCredentials: (creds: Credentials) => {
        set({ credentials: creds, isAuthenticated: true });
      },

      clearCredentials: () => {
        set({ credentials: null, isAuthenticated: false });
      },

      hasCredentials: () => {
        const { credentials } = get();
        if (!credentials) return false;

        const hasGitHub = !!(
          credentials.githubToken &&
          credentials.githubOwner &&
          credentials.githubRepo
        );

        const provider = credentials.llmProvider || 'anthropic';
        const key = provider === 'anthropic' ? credentials.anthropicKey
          : provider === 'openai' ? credentials.openaiKey
          : credentials.geminiKey;

        return hasGitHub && !!key;
      },

      getLLMKey: (provider: LLMProvider) => {
        const { credentials } = get();
        if (!credentials) return undefined;

        if (provider === 'anthropic') return credentials.anthropicKey;
        if (provider === 'openai') return credentials.openaiKey;
        if (provider === 'gemini') return credentials.geminiKey;
        return undefined;
      },
    }),
    {
      name: 'ai-review-auth',
      partialize: (state) => ({ credentials: state.credentials, isAuthenticated: state.isAuthenticated }),
    }
  )
);