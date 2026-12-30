/**
 * Login Page for ENJ.
 * Authenticates with Better Auth (email/password + Google OAuth + Forgot password reset).
 * Adaptive styling for both Default Light (White) mode and Dark mode.
 */

import React, { useState, useEffect } from 'react';
import { Mail, Lock, ArrowRight, AlertCircle, GoogleIcon } from '@/components/ui/icons';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Logo } from '../../components/ui/Logo';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { consumeReturnPath, saveReturnPath } from '../../lib/guest-auth';

export interface LoginPageProps {
  onNavigate: (path: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onNavigate }) => {
  const { signIn, isLoading } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get('error');
    const desc = params.get('error_description');
    if (err) {
      const errorMap: Record<string, string> = {
        access_denied: 'Google sign-in was cancelled.',
        state_mismatch: 'Your login session expired. Please click Continue with Google again.',
        please_restart_the_process: 'Your login session expired. Please try again.',
        unable_to_create_user: 'Could not create your Enj account from Google profile.',
        invalid_code: 'Google authorization expired or could not be verified. Please try again.',
        oauth_code_verification_failed: 'Google authorization failed. Check client secret & redirect URI.',
        account_not_linked:
          'An account with this email already exists and could not be linked automatically. Sign in with your email and password instead.',
      };
      setFormError(
        errorMap[err] ||
          (desc ? `Google sign-in failed: ${desc}` : `Google sign-in failed (${err}). Please try again.`),
      );
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email || !password) {
      setFormError('Please enter your email and password.');
      return;
    }

    try {
      await signIn(email, password);
      showToast('Welcome back to ENJ', 'success');
      onNavigate(consumeReturnPath());
    } catch (err: any) {
      setFormError(err?.message || 'Invalid email or password.');
    }
  };

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setIsGoogleLoading(true);
    try {
      const returnTo = consumeReturnPath();
      saveReturnPath(returnTo);
      await api.auth.signInWithGoogle(returnTo);
    } catch (err: any) {
      setIsGoogleLoading(false);
      setFormError(err?.message || 'Unable to connect to Google sign-in.');
    }
  };

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-3xl p-8 shadow-xl transition-colors">
        {/* Header Branding with Custom ENJ Logo */}
        <div className="text-center mb-7">
          <div className="flex justify-center mb-3">
            <Logo variant="icon" size="lg" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-[#f3f4f6]">
            Sign in to ENJ
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Access your feed, stories, discussions, and personal network.
          </p>
        </div>

        {formError && (
          <div className="mb-5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 flex items-center gap-2.5 text-xs text-rose-600 dark:text-rose-300 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={isLoading || isGoogleLoading}
          className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#2d333b] bg-white dark:bg-[#121418] hover:bg-slate-50 dark:hover:bg-[#22272e] text-sm font-semibold text-slate-800 dark:text-[#f3f4f6] transition-colors cursor-pointer disabled:opacity-60"
        >
          <GoogleIcon className="w-4 h-4" />
          <span>{isGoogleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
        </button>

        <div className="relative my-5 flex items-center">
          <div className="flex-1 border-t border-slate-200/80 dark:border-[#2d333b]" />
          <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
            or
          </span>
          <div className="flex-1 border-t border-slate-200/80 dark:border-[#2d333b]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email address"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            icon={<Mail className="w-4 h-4" />}
            required
            autoComplete="email"
          />

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                Password
              </label>
              <button
                type="button"
                onClick={() => onNavigate('/forgot-password')}
                className="text-xs font-semibold text-[#FF3366] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <Input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              icon={<Lock className="w-4 h-4" />}
              required
              autoComplete="current-password"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            className="w-full mt-2"
            isLoading={isLoading}
          >
            <span>Sign In</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </form>

        <div className="mt-5 text-center">
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Don't have an account?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/signup')}
              className="text-[#FF3366] font-bold hover:underline cursor-pointer"
            >
              Create account
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
