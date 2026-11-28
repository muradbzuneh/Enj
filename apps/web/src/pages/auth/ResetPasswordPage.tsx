/**
 * Reset Password Page for ENJ.
 * Completes Better Auth password reset using the ?token= query parameter.
 */

import React, { useState, useMemo } from 'react';
import { Lock, ArrowRight, AlertCircle, CheckCircle2 } from '@/components/ui/icons';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Logo } from '../../components/ui/Logo';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';

export interface ResetPasswordPageProps {
  onNavigate: (path: string) => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({ onNavigate }) => {
  const { showToast } = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  const { token, linkError } = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      token: params.get('token') || '',
      linkError: params.get('error') || '',
    };
  }, []);

  const [error, setError] = useState<string | null>(
    linkError ? 'This reset link has expired or is invalid. Please request a new one.' : null,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError('Missing password reset token. Please use the link from your email.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.auth.resetPassword(newPassword, token);
      setIsComplete(true);
      showToast('Password updated. You can sign in now.', 'success');
    } catch (err: any) {
      setError(err?.message || 'Unable to reset password. The link may have expired.');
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
            Choose a new password
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Use at least 8 characters to keep your ENJ account secure.
          </p>
        </div>

        {isComplete ? (
          <div className="space-y-5 text-center">
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" filled />
              <p className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">
                Password updated
              </p>
              <p className="text-xs text-slate-600 dark:text-zinc-300">
                Your new password is active. Sign in to continue.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => onNavigate('/login')}
              className="w-full"
            >
              Go to Sign in
            </Button>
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
              label="New password"
              type="password"
              placeholder="At least 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              icon={<Lock className="w-4 h-4" />}
              minLength={8}
              required
              autoComplete="new-password"
            />

            <Input
              label="Confirm new password"
              type="password"
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              icon={<Lock className="w-4 h-4" />}
              minLength={8}
              required
              autoComplete="new-password"
            />

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full"
              isLoading={isSubmitting}
              disabled={!token}
            >
              <span>Save new password</span>
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>

            {(!token || linkError) && (
              <button
                type="button"
                onClick={() => onNavigate('/forgot-password')}
                className="w-full py-1.5 text-xs font-semibold text-[#FF3366] hover:underline cursor-pointer text-center"
              >
                Request a new reset link
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
