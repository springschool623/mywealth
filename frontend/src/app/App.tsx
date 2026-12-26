import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Briefcase,
  CandlestickChart,
  Crown,
  FlaskConical,
  FolderTree,
  Gem,
  LayoutDashboard,
  Loader2,
  LogOut,
  Moon,
  PiggyBank,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { useTheme } from '@/app/theme-provider';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { AuthPage } from '@/features/auth/auth-page';

const DashboardPage = lazy(() =>
  import('@/features/dashboard/dashboard-page').then((m) => ({ default: m.DashboardPage })),
);
const AccountsPage = lazy(() =>
  import('@/features/finance/accounts-page').then((m) => ({ default: m.AccountsPage })),
);
const TransactionsPage = lazy(() =>
  import('@/features/finance/transactions-page').then((m) => ({ default: m.TransactionsPage })),
);
const BudgetsPage = lazy(() =>
  import('@/features/finance/budgets-page').then((m) => ({ default: m.BudgetsPage })),
);
const ReportsPage = lazy(() =>
  import('@/features/finance/reports-page').then((m) => ({ default: m.ReportsPage })),
);
const AssetsLiabilitiesPage = lazy(() =>
  import('@/features/assets/assets-liabilities-page').then((m) => ({
    default: m.AssetsLiabilitiesPage,
  })),
);
const CategoriesPage = lazy(() =>
  import('@/features/finance/categories-page').then((m) => ({ default: m.CategoriesPage })),
);
const TradingPage = lazy(() =>
  import('@/features/trading/trading-page').then((m) => ({ default: m.TradingPage })),
);
const RiskPage = lazy(() =>
  import('@/features/risk/risk-page').then((m) => ({ default: m.RiskPage })),
);
const PlaybookPage = lazy(() =>
  import('@/features/playbook/playbook-page').then((m) => ({ default: m.PlaybookPage })),
);
const InvestmentsPage = lazy(() =>
  import('@/features/investments/investments-page').then((m) => ({ default: m.InvestmentsPage })),
);
const MarketPage = lazy(() =>
  import('@/features/market/market-page').then((m) => ({ default: m.MarketPage })),
);
const BacktestingPage = lazy(() =>
  import('@/features/backtesting/backtesting-page').then((m) => ({ default: m.BacktestingPage })),
);
const GoalsPage = lazy(() =>
  import('@/features/goals/goals-page').then((m) => ({ default: m.GoalsPage })),
);
const ImportsPage = lazy(() =>
  import('@/features/imports/imports-page').then((m) => ({ default: m.ImportsPage })),
);
const AiAssistantPage = lazy(() =>
  import('@/features/ai-assistant/ai-assistant-page').then((m) => ({ default: m.AiAssistantPage })),
);
const SaasPage = lazy(() =>
  import('@/features/saas/saas-page').then((m) => ({ default: m.SaasPage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/settings-page').then((m) => ({ default: m.SettingsPage })),
);

const ENABLE_BACKTESTING = import.meta.env.VITE_FEATURE_BACKTESTING_ENABLED === 'true';
const ENABLE_SAAS = import.meta.env.VITE_FEATURE_SAAS_ENABLED === 'true';

function PageLoader() {
  return (
    <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" />
      Đang tải trang...
    </div>
  );
}

export function App() {
  const { user, status, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang kiểm tra phiên đăng nhập...
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated' || !user) {
    return <AuthPage />;
  }

  const navItems = [
    { path: '/', label: 'Tổng quan', icon: LayoutDashboard },
    { path: '/accounts', label: 'Tài khoản', icon: Wallet },
    { path: '/transactions', label: 'Giao dịch', icon: ArrowLeftRight },
    { path: '/budgets', label: 'Ngân sách', icon: PiggyBank },
    { path: '/reports', label: 'Báo cáo', icon: BarChart3 },
    { path: '/assets', label: 'Tài sản & Nợ', icon: Gem },
    { path: '/categories', label: 'Danh mục', icon: FolderTree },
    { path: '/trading', label: 'Trading', icon: CandlestickChart },
    { path: '/risk', label: 'Risk Center', icon: ShieldAlert },
    { path: '/playbook', label: 'Playbook', icon: BookOpen },
    { path: '/investments', label: 'Đầu tư WAC', icon: Briefcase },
    { path: '/market', label: 'Thị trường', icon: TrendingUp },
    ...(ENABLE_BACKTESTING
      ? ([{ path: '/backtesting', label: 'Backtesting', icon: FlaskConical }] as const)
      : []),
    { path: '/goals', label: 'Mục tiêu', icon: Target },
    { path: '/imports', label: 'Import CSV', icon: Upload },
    { path: '/assistant', label: 'Trợ lý AI', icon: Sparkles },
    ...(ENABLE_SAAS
      ? ([{ path: '/saas', label: 'Gói & Pháp lý', icon: Crown }] as const)
      : []),
    { path: '/settings', label: 'Cài đặt', icon: Settings },
  ] as const;

  const pageMeta: Record<string, { title: string; subtitle: string }> = {
    '/': {
      title: 'Tổng quan Net Worth SSOT',
      subtitle: 'Chống đếm trùng tài sản, 3 vùng vốn và dòng tiền thực.',
    },
    '/accounts': {
      title: 'Tài khoản tài chính',
      subtitle: 'Quản lý 3 vùng vốn, số dư đầu kỳ và đối soát bằng giao dịch ADJUSTMENT.',
    },
    '/transactions': {
      title: 'Giao dịch & Chuyển khoản nội bộ',
      subtitle: 'Ghi nhanh Thu/Chi, chuyển khoản 2 bút toán và lịch sử dòng tiền.',
    },
    '/budgets': {
      title: 'Ngân sách tháng',
      subtitle: 'Theo dõi hạn mức chi tiêu theo danh mục bằng decimal.js.',
    },
    '/reports': {
      title: 'Báo cáo tài chính',
      subtitle: 'Biểu đồ Thu vs Chi, cơ cấu chi tiêu & phân bổ 3 vùng vốn thực tế.',
    },
    '/assets': {
      title: 'Tài sản thủ công, Nợ & Tỷ giá FX',
      subtitle: 'Định giá thủ công (MANUAL), dư nợ, tỷ giá quy đổi và lịch sử audit_logs.',
    },
    '/categories': {
      title: 'Danh mục Thu / Chi',
      subtitle: 'Phân loại giao dịch theo cấu trúc cha-con.',
    },
    '/trading': {
      title: 'Trading Workflow',
      subtitle: 'Position Size Calculator, Trading Journal cô lập PAPER/REAL & Analytics.',
    },
    '/risk': {
      title: 'Risk Center',
      subtitle: 'Quản trị giới hạn rủi ro, quy tắc và cảnh báo (ví dụ học tập).',
    },
    '/playbook': {
      title: 'Trading Playbook',
      subtitle: 'Sổ tay kiến thức & setup giao dịch bằng Markdown.',
    },
    '/investments': {
      title: 'Đầu tư dài hạn (WAC)',
      subtitle: 'Portfolios, Instruments, Batch Price Update & giá vốn bình quân gia quyền.',
    },
    '/market': {
      title: 'Xu hướng thị trường & Đánh giá mỗi ngày',
      subtitle: 'Read-Only · Cron đồng bộ Giá/FX & cảnh báo biến động thống kê.',
    },
    '/backtesting': {
      title: 'Backtesting định lượng (Python FastAPI)',
      subtitle: 'HYPOTHETICAL · Mô phỏng SMA Crossover & Mean Reversion bằng Decimal.',
    },
    '/goals': {
      title: 'Mục tiêu tài chính',
      subtitle: 'Theo dõi tiến độ và mô phỏng kịch bản (luôn gắn nhãn GIẢ ĐỊNH).',
    },
    '/imports': {
      title: 'Import CSV & Rollback',
      subtitle: 'Xem trước, chống trùng SHA-256 fingerprint và hỗ trợ hoàn tác.',
    },
    '/assistant': {
      title: 'Trợ lý AI chỉ đọc',
      subtitle: 'LOCAL_RULE_ENGINE · Giải thích dữ liệu của chính bạn sau khi xác nhận Quyền riêng tư.',
    },
    '/saas': {
      title: 'Gói SaaS (SANDBOX) & Pháp lý VN',
      subtitle: 'Quản lý giới hạn sử dụng mô phỏng & checklist tuân thủ trước khi mở công khai.',
    },
    '/settings': {
      title: 'Cài đặt tài khoản',
      subtitle: 'Thay đổi cài đặt sẽ được ghi nhận vào bảng audit_logs.',
    },
  };

  const currentMeta = pageMeta[location.pathname] ?? pageMeta['/']!;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="flex min-h-screen flex-col md:flex-row">
        <aside className="flex w-full flex-col border-b border-border bg-card p-4 md:w-72 md:border-b-0 md:border-r">
          <div className="mb-6 flex items-center justify-between md:justify-start md:gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold leading-none">MyWealth</p>
                <p className="text-xs text-muted-foreground">Personal-first · v0.1.0</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="icon"
              className="md:hidden"
              onClick={toggleTheme}
              aria-label="Đổi giao diện sáng/tối"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors ${
                    active
                      ? 'bg-accent font-medium text-accent-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-6 space-y-3 md:mt-auto">
            <div className="rounded-md border border-border bg-muted/40 p-3 text-xs">
              <p className="truncate font-medium text-foreground">
                {user.fullName ?? user.email}
              </p>
              <p className="truncate text-muted-foreground">{user.email}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Báo cáo: {user.settings.reportingCurrency} · {user.settings.timezone}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => void logout()}
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </Button>
          </div>
        </aside>

        <main className="min-w-0 flex-1 p-4 md:p-8">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{currentMeta.title}</h1>
              <p className="text-sm text-muted-foreground">{currentMeta.subtitle}</p>
            </div>
            <div className="hidden items-center gap-2 md:flex">
              <Button variant="outline" size="sm" onClick={toggleTheme}>
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-4 w-4" /> Giao diện sáng
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4" /> Giao diện tối
                  </>
                )}
              </Button>
            </div>
          </header>

          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/accounts" element={<AccountsPage />} />
              <Route path="/transactions" element={<TransactionsPage />} />
              <Route path="/budgets" element={<BudgetsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/assets" element={<AssetsLiabilitiesPage />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/trading" element={<TradingPage />} />
              <Route path="/risk" element={<RiskPage />} />
              <Route path="/playbook" element={<PlaybookPage />} />
              <Route path="/investments" element={<InvestmentsPage />} />
              <Route path="/market" element={<MarketPage />} />
              {ENABLE_BACKTESTING && (
                <Route path="/backtesting" element={<BacktestingPage />} />
              )}
              <Route path="/goals" element={<GoalsPage />} />
              <Route path="/imports" element={<ImportsPage />} />
              <Route path="/assistant" element={<AiAssistantPage />} />
              {ENABLE_SAAS && <Route path="/saas" element={<SaasPage />} />}
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<DashboardPage />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </div>
  );
}
