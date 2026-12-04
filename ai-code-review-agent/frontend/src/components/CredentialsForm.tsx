import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { CheckCircle2, Brain, Zap, Sparkles } from 'lucide-react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Card, CardFooter } from './ui/Card';
import { useAuthStore } from '../store/authStore';
import toast from 'react-hot-toast';
import type { Credentials, LLMProvider } from '../types';

interface CredentialsFormProps {
  onSuccess: () => void;
}

const PROVIDERS: { value: LLMProvider; label: string; icon: React.ReactNode; keyName: keyof Credentials; prefix: string; url: string }[] = [
  {
    value: 'anthropic',
    label: 'Anthropic Claude',
    icon: <Brain className="w-4 h-4" />,
    keyName: 'anthropicKey',
    prefix: 'sk-ant-',
    url: 'console.anthropic.com/settings/keys',
  },
  {
    value: 'openai',
    label: 'OpenAI GPT',
    icon: <Zap className="w-4 h-4" />,
    keyName: 'openaiKey',
    prefix: 'sk-',
    url: 'platform.openai.com/api-keys',
  },
  {
    value: 'gemini',
    label: 'Google Gemini',
    icon: <Sparkles className="w-4 h-4" />,
    keyName: 'geminiKey',
    prefix: '',
    url: 'makersuite.google.com/app/apikey',
  },
];

export function CredentialsForm({ onSuccess }: CredentialsFormProps) {
  const { setCredentials } = useAuthStore();
  const [selectedProvider, setSelectedProvider] = useState<LLMProvider>('anthropic');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Credentials>({
    mode: 'onBlur',
    defaultValues: {
      llmProvider: 'anthropic',
    },
  });

  const onSubmit = (data: Credentials) => {
    setCredentials(data);
    toast.success('Credentials saved successfully!');
    onSuccess();
  };

  const validateToken = (value: string) => {
    if (!value) return 'GitHub token is required';
    if (!value.startsWith('ghp_') && !value.startsWith('github_pat_')) {
      return 'Token should start with ghp_ or github_pat_';
    }
    return true;
  };

  const validateProviderKey = (provider: LLMProvider) => (value: string | number | undefined) => {
    const p = PROVIDERS.find(pr => pr.value === provider)!;
    const strValue = String(value || '');
    if (!strValue) return `${p.label} API key is required`;
    if (p.prefix && !strValue.startsWith(p.prefix)) {
      return `Key should start with ${p.prefix}`;
    }
    return true;
  };

  const currentProvider = PROVIDERS.find(p => p.value === selectedProvider)!;

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-md animate-fade-in">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary-100 dark:bg-primary-900/30 mb-4">
            <svg className="w-8 h-8 text-primary-600 dark:text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">AI Code Review Agent</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">Configure your credentials to start reviewing PRs</p>
        </div>

        <Card variant="elevated" padding="lg">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <Input
              {...register('githubToken', { validate: validateToken })}
              type="password"
              label="GitHub Personal Access Token"
              placeholder="ghp_xxxxxxxxxxxx"
              error={errors.githubToken?.message as string}
              helperText="Create a token at github.com/settings/tokens with 'repo' scope"
            />

            <div className="space-y-3">
              <label className="label">LLM Provider</label>
              <div className="grid grid-cols-3 gap-2">
                {PROVIDERS.map((provider) => (
                  <button
                    key={provider.value}
                    type="button"
                    onClick={() => {
                      setSelectedProvider(provider.value);
                      setValue('llmProvider', provider.value);
                    }}
                    className={`relative p-3 rounded-lg border-2 transition-all flex flex-col items-center gap-2 ${
                      selectedProvider === provider.value
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                        : 'border-slate-200 dark:border-slate-700 hover:border-primary-300 dark:hover:border-primary-700'
                    }`}
                  >
                    <div className="flex items-center justify-center w-8 h-8 rounded-lg"
                      style={{ backgroundColor: selectedProvider === provider.value ? 'var(--primary-100)' : 'var(--slate-100)' }}>
                      {provider.icon}
                    </div>
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{provider.label}</span>
                    {selectedProvider === provider.value && (
                      <div className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary-500 text-white text-xs flex items-center justify-center">
                        ✓
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Input
                {...register(currentProvider.keyName, { validate: validateProviderKey(selectedProvider) })}
                type="password"
                label={`${currentProvider.label} API Key`}
                placeholder={currentProvider.prefix ? `${currentProvider.prefix}xxxxxxxxxxxx` : 'your-api-key'}
                error={errors[currentProvider.keyName]?.message as string}
                helperText={`Get your key at ${currentProvider.url}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                {...register('githubOwner', { required: 'Owner is required' })}
                label="GitHub Owner"
                placeholder="octocat"
                error={errors.githubOwner?.message as string}
                helperText="Username or organization"
              />
              <Input
                {...register('githubRepo', { required: 'Repository is required' })}
                label="Repository"
                placeholder="Hello-World"
                error={errors.githubRepo?.message as string}
                helperText="Repository name"
              />
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700">
              <div className="flex items-start gap-3">
                <svg className="w-5 h-5 text-primary-600 dark:text-primary-400 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div className="text-sm text-slate-700 dark:text-slate-300">
                  <p className="font-medium">Your credentials are stored locally</p>
                  <p>They never leave your browser and are only used to make API calls to GitHub and your selected LLM provider.</p>
                </div>
              </div>
            </div>

            <CardFooter className="pt-6">
              <Button
                type="submit"
                className="w-full"
                size="lg"
                loading={isSubmitting}
              >
                <CheckCircle2 className="w-4 h-4" />
                Save & Continue
              </Button>
            </CardFooter>
          </form>
        </Card>

        <p className="text-center text-sm text-slate-500 dark:text-slate-400 mt-6">
          By continuing, you agree to send your code to your selected LLM provider for analysis.
        </p>
      </div>
    </div>
  );
}