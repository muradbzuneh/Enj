/**
 * Forgot Password Page for ENJ.
 * Requests a password reset email delivered via Resend through Better Auth.
 */

import React, { useState } from 'react';
import { Mail, ArrowLeft, ArrowRight, AlertCircle, CheckCircle2 } from '@/components/ui/icons';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Logo } from '../../components/ui/Logo';
import { api } from '../../services/api';

export interface ForgotPasswordPageProps {
  onNavigate: (path: string) => void;
}

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({ onNavigate }) => {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.auth.requestPasswordReset(email);
      setIsSent(true);
    } catch (err: any) {
      setError(err?.message || 'Unable to send reset email. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-3xl p-8 shadow-xl transition-colors">
        <div className="text-center mb-7">
          <div className="flex justify-center mb-3">
            <Logo variant="icon" size="lg" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-[#f3f4f6]">
            Reset your password
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Enter your account email and we will send you a reset link.
          </p>
        </div>

        {isSent ? (
          <div className="space-y-5 text-center">
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" filled />
              <p className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">
                Check your inbox
              </p>
              <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                If an account exists for <span className="font-semibold">{email}</span>, we sent a password reset link to that address.
              </p>
            </div>

            <div className="space-y-2">
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => onNavigate('/login')}
                className="w-full"
              >
                Back to Sign in
              </Button>
              <button
                type="button"
                onClick={() => setIsSent(false)}
                className="w-full py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
              >
                Try a different email
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 flex items-center gap-2.5 text-xs text-rose-600 dark:text-rose-300 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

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

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full"
              isLoading={isSubmitting}
            >
              <span>Send reset link</span>
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>

            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="w-full inline-flex items-center justify-center gap-1.5 pt-2 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign in</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
