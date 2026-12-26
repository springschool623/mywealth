import { LoginRequestSchema, RegisterRequestSchema } from '@mywealth/shared';
import { AlertTriangle, Loader2, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/features/auth/auth-context';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiClientError } from '@/lib/api-client';

type AuthMode = 'login' | 'register';

export function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (mode === 'login') {
      const parsed = LoginRequestSchema.safeParse({ email, password });
      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Thông tin đăng nhập chưa hợp lệ');
        return;
      }
      setSubmitting(true);
      try {
        await login(parsed.data);
      } catch (err) {
        if (err instanceof ApiClientError) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage('Không thể đăng nhập. Vui lòng thử lại.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const parsed = RegisterRequestSchema.safeParse({
      email,
      password,
      ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Thông tin đăng ký chưa hợp lệ');
      return;
    }

    setSubmitting(true);
    try {
      await register(parsed.data);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'REGISTRATION_DISABLED') {
        setErrorMessage(
          'Đăng ký tài khoản mới đang tạm tắt (APP_REGISTRATION_ENABLED=false). Vui lòng đăng nhập bằng tài khoản đã tạo hoặc bật cờ này trong môi trường máy chủ.',
        );
      } else if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Không thể đăng ký tài khoản. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <div className="w-full max-w-md animate-scale-in space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">MyWealth</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tài chính cá nhân &amp; Quy trình học Trading kỷ luật (Personal-first)
          </p>
        </div>

        <Card>
          <CardHeader>
            <Tabs
              value={mode}
              onValueChange={(val) => {
                setMode(val as AuthMode);
                setErrorMessage(null);
              }}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Đăng nhập</TabsTrigger>
                <TabsTrigger value="register">Đăng ký</TabsTrigger>
              </TabsList>
            </Tabs>
            <CardTitle className="pt-3">
              {mode === 'login' ? 'Chào mừng trở lại' : 'Tạo tài khoản MyWealth'}
            </CardTitle>
            <CardDescription>
              {mode === 'login'
                ? 'Phiên đăng nhập được bảo vệ bằng HttpOnly cookie (không lưu token trên trình duyệt).'
                : 'Sau khi tạo tài khoản cá nhân đầu tiên, nên đổi APP_REGISTRATION_ENABLED=false.'}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <Label htmlFor="auth-fullname">Họ và tên (tùy chọn)</Label>
                  <Input
                    id="auth-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="auth-email">Email</Label>
                <Input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-password">Mật khẩu</Label>
                <Input
                  id="auth-password"
                  type="password"
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'}
                />
              </div>

              {errorMessage && (
                <Alert variant="destructive">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </Button>
            </form>

            <div className="mt-4 flex justify-center">
              <Badge variant="secondary" className="text-[11px]">
                Bảo mật: JWT HttpOnly · Refresh Token Rotation (SHA-256)
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
