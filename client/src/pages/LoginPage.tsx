import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useNavigate, useLocation } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Lock, Mail, Sparkles, Store, User } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiError, IS_DEMO_MODE, api, isDemoModeActive, setRuntimeDemoMode } from '@/lib/api';

const authFormSchema = z.object({
  fullName: z.string().trim().optional(),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type AuthFormValues = z.infer<typeof authFormSchema>;

const SETUP_ERROR_CODES = new Set([
  'DATABASE_NOT_CONFIGURED',
  'DATABASE_NOT_INITIALIZED',
  'DATABASE_UNAVAILABLE',
]);

export function LoginPage() {
  const { login, setupAdmin, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showDemoFallback, setShowDemoFallback] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [setupModeOverride, setSetupModeOverride] = useState<boolean | null>(null);

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';
  const demoActive = isDemoModeActive();

  const { data: healthData, error: healthError } = useQuery({
    queryKey: ['api', 'health'],
    queryFn: async () => {
      const res = await api.get<{ status: string; database: string; needsSetup?: boolean }>('/health');
      return res.data;
    },
    enabled: !demoActive,
    retry: false,
    staleTime: 30 * 1000,
  });

  const healthApiError = healthError instanceof ApiError ? healthError : null;
  const isBackendSetupPending = Boolean(
    healthApiError &&
      (SETUP_ERROR_CODES.has(healthApiError.code) || healthApiError.status === 404)
  );
  const isInitialSetupMode =
    !IS_DEMO_MODE &&
    !isBackendSetupPending &&
    (setupModeOverride !== null ? setupModeOverride : Boolean(healthData?.needsSetup));

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AuthFormValues>({
    resolver: zodResolver(authFormSchema),
    defaultValues: {
      fullName: 'Murad Sufiyan',
      email: IS_DEMO_MODE ? 'admin@muradshop.demo' : '',
      password: IS_DEMO_MODE ? 'DemoAdmin123!' : '',
    },
  });

  if (isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const handleLaunchDemo = async () => {
    setServerError(null);
    setDemoLoading(true);
    try {
      setRuntimeDemoMode(true);
      await login({
        email: 'admin@muradshop.demo',
        password: 'demo-preview-session',
      });
      navigate(from, { replace: true });
    } catch {
      setRuntimeDemoMode(false);
      setServerError('Unable to launch Interactive Demo Mode right now.');
    } finally {
      setDemoLoading(false);
    }
  };

  const onSubmit = async (values: AuthFormValues) => {
    setServerError(null);

    if (isInitialSetupMode) {
      const fullName = values.fullName?.trim() || 'Murad Sufiyan';
      if (fullName.length < 2) {
        setError('fullName', { message: 'Full name must be at least 2 characters' });
        return;
      }
      if (values.password.length < 8) {
        setError('password', { message: 'Password must be at least 8 characters' });
        return;
      }
      try {
        await setupAdmin({
          fullName,
          email: values.email,
          password: values.password,
        });
        navigate(from, { replace: true });
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.status === 403) {
            setSetupModeOverride(false);
          }
          setServerError(error.message);
        } else {
          setServerError('Unable to create administrator account. Please try again.');
        }
      }
      return;
    }

    try {
      await login({
        email: values.email,
        password: values.password,
      });
      navigate(from, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'SETUP_REQUIRED') {
          setSetupModeOverride(true);
          setServerError(null);
          return;
        }
        if (SETUP_ERROR_CODES.has(error.code) || error.status === 404) {
          setShowDemoFallback(true);
        }
        setServerError(error.message);
      } else {
        setServerError('Unable to sign in. Please check your connection and try again.');
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">Murad Shop</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Grocery Inventory &amp; Business Management Platform
          </p>
        </div>

        <Card className="shadow-md">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">
              {isInitialSetupMode ? 'Admin Sign In & Setup' : 'Sign in to your account'}
            </CardTitle>
            <CardDescription>
              {IS_DEMO_MODE
                ? 'Interactive preview with Admin, Manager, and Cashier (Cash Collector) roles.'
                : isInitialSetupMode
                  ? 'First-time launch on this cloud database: enter your Admin email and password to activate your account and sign in.'
                  : 'Sign in with your Admin, Manager, or Cashier (Cash Collector) credentials.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {IS_DEMO_MODE ? (
                <div className="flex items-start gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs text-foreground">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-semibold">Live Demo Preview Mode</p>
                    <p className="text-muted-foreground">
                      Demo admin credentials are pre-filled below. Inside Users &amp; Roles you can also create Manager or Cash Collector logins.
                    </p>
                  </div>
                </div>
              ) : null}

              {isInitialSetupMode ? (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  <div>
                    <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                      First-Time Admin Activation
                    </p>
                    <p className="text-muted-foreground">
                      Enter your Admin email and password (8+ chars). Once created, you can add Manager and Cash Collector accounts under Users &amp; Roles.
                    </p>
                  </div>
                </div>
              ) : null}

              {!IS_DEMO_MODE && isBackendSetupPending && healthApiError ? (
                <div className="space-y-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-xs text-foreground">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <div className="space-y-1">
                      <p className="font-semibold text-amber-600 dark:text-amber-400">
                        Cloud Database Not Connected
                      </p>
                      <p className="text-muted-foreground leading-relaxed">
                        {healthApiError.message}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    disabled={demoLoading || isSubmitting}
                    onClick={handleLaunchDemo}
                  >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                    {demoLoading ? 'Starting Demo...' : 'Launch Interactive Demo Mode'}
                  </Button>
                </div>
              ) : null}

              {serverError ? (
                <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                  <p>{serverError}</p>
                  {showDemoFallback && !isBackendSetupPending ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      disabled={demoLoading || isSubmitting}
                      onClick={handleLaunchDemo}
                    >
                      <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                      {demoLoading ? 'Starting Demo...' : 'Launch Interactive Demo Mode'}
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {isInitialSetupMode ? (
                <div className="space-y-1.5">
                  <Label htmlFor="fullName">Full Name</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="fullName"
                      type="text"
                      autoComplete="name"
                      placeholder="Murad Sufiyan"
                      className="pl-9"
                      {...register('fullName')}
                    />
                  </div>
                  {errors.fullName ? (
                    <p className="text-xs text-destructive">{errors.fullName.message}</p>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="muradshop@gmail.com"
                    className="pl-9"
                    {...register('email')}
                  />
                </div>
                {errors.email ? (
                  <p className="text-xs text-destructive">{errors.email.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isInitialSetupMode ? 'new-password' : 'current-password'}
                    placeholder={
                      isInitialSetupMode ? 'Choose a password (8+ characters)' : 'Enter your password'
                    }
                    className="pl-9 pr-10"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password ? (
                  <p className="text-xs text-destructive">{errors.password.message}</p>
                ) : null}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting || demoLoading}>
                {isSubmitting
                  ? isInitialSetupMode
                    ? 'Creating account...'
                    : 'Signing in...'
                  : IS_DEMO_MODE
                    ? 'Enter Live Demo'
                    : isInitialSetupMode
                      ? 'Create Admin & Sign In'
                      : 'Sign In'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
