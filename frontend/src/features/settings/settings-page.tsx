import {
  UpdateUserSettingsRequestSchema,
  type CurrencyCode,
  type ThemeMode,
} from '@mywealth/shared';
import { AlertTriangle, CheckCircle2, Loader2, Save } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/features/auth/auth-context';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { ApiClientError } from '@/lib/api-client';

const CURRENCY_OPTIONS: readonly CurrencyCode[] = ['VND', 'USD', 'EUR', 'SGD', 'JPY'];
const TIMEZONE_OPTIONS = [
  'Asia/Ho_Chi_Minh',
  'Asia/Singapore',
  'Asia/Tokyo',
  'UTC',
  'America/New_York',
] as const;
const LOCALE_OPTIONS = [
  { value: 'vi-VN', label: 'Tiếng Việt (vi-VN)' },
  { value: 'en-US', label: 'English (en-US)' },
] as const;

export function SettingsPage() {
  const { user, updateSettings } = useAuth();
  const [reportingCurrency, setReportingCurrency] = useState<string>(
    user?.settings.reportingCurrency ?? 'VND',
  );
  const [timezone, setTimezone] = useState<string>(
    user?.settings.timezone ?? 'Asia/Ho_Chi_Minh',
  );
  const [locale, setLocale] = useState<string>(user?.settings.locale ?? 'vi-VN');
  const [theme, setTheme] = useState<ThemeMode>(user?.settings.theme ?? 'dark');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<
    | { type: 'success'; message: string }
    | { type: 'error'; message: string }
    | null
  >(null);

  if (!user) {
    return null;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    const parsed = UpdateUserSettingsRequestSchema.safeParse({
      reportingCurrency,
      timezone,
      locale,
      theme,
    });
    if (!parsed.success) {
      setFeedback({
        type: 'error',
        message: parsed.error.issues[0]?.message ?? 'Cài đặt không hợp lệ',
      });
      return;
    }

    setSaving(true);
    try {
      await updateSettings(parsed.data);
      setFeedback({
        type: 'success',
        message: 'Đã lưu cài đặt thành công (đã ghi nhật ký audit_logs).',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'Không thể cập nhật cài đặt. Vui lòng thử lại.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Cài đặt tài khoản &amp; hiển thị</h2>
        <p className="text-sm text-muted-foreground">
          Cấu hình đồng bộ trên máy chủ qua{' '}
          <code className="font-mono text-xs">PATCH /api/v1/users/settings</code>
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Thông tin tài khoản</CardTitle>
          <CardDescription>Cập nhật gần nhất: {user.settings.updatedAt}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-md border border-border p-3">
            <p className="text-xs text-muted-foreground">Email</p>
            <p className="mt-1 font-medium">{user.email}</p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-xs text-muted-foreground">Vai trò</p>
            <Badge variant="secondary" className="mt-1">
              {user.role}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tùy chọn hiển thị &amp; kế toán</CardTitle>
          <CardDescription>
            Thay đổi sẽ được lưu vào PostgreSQL và ghi vết trong bảng bất biến{' '}
            <code className="font-mono text-xs">audit_logs</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="setting-currency">Tiền tệ báo cáo mặc định</Label>
                <Select
                  id="setting-currency"
                  value={reportingCurrency}
                  onChange={(e) => setReportingCurrency(e.target.value)}
                >
                  {CURRENCY_OPTIONS.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setting-timezone">Múi giờ hiển thị</Label>
                <Select
                  id="setting-timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setting-locale">Ngôn ngữ / Định dạng vùng</Label>
                <Select
                  id="setting-locale"
                  value={locale}
                  onChange={(e) => setLocale(e.target.value)}
                >
                  {LOCALE_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setting-theme">Giao diện mặc định</Label>
                <Select
                  id="setting-theme"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as ThemeMode)}
                >
                  <option value="dark">Tối (Dark)</option>
                  <option value="light">Sáng (Light)</option>
                </Select>
              </div>
            </div>

            {feedback && (
              <Alert variant={feedback.type === 'success' ? 'success' : 'destructive'}>
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <AlertDescription>{feedback.message}</AlertDescription>
              </Alert>
            )}

            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Lưu cài đặt
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
