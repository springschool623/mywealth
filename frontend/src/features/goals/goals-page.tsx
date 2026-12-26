import {
  formatMoney,
  formatPercent,
  parseShorthandAmount,
  type FinancialGoalDto,
  type GoalSimulationResultDto,
} from '@mywealth/shared';
import { Plus, Target } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';

function tryParse(raw: string): string | null {
  try {
    return parseShorthandAmount(raw);
  } catch {
    return null;
  }
}

export function GoalsPage() {
  const [goals, setGoals] = useState<FinancialGoalDto[]>([]);
  const [name, setName] = useState('');
  const [goalType, setGoalType] = useState('EMERGENCY_FUND');
  const [targetRaw, setTargetRaw] = useState('');
  const [currentRaw, setCurrentRaw] = useState('0');
  const [ccy, setCcy] = useState('VND');
  const [targetDate, setTargetDate] = useState('2030-12-31');

  const [simGoal, setSimGoal] = useState<FinancialGoalDto | null>(null);
  const [simMonthly, setSimMonthly] = useState('5tr');
  const [simReturn, setSimReturn] = useState('8');
  const [simInflation, setSimInflation] = useState('3.5');
  const [simMonths, setSimMonths] = useState('60');
  const [simResult, setSimResult] = useState<GoalSimulationResultDto | null>(null);

  const load = useCallback(async () => {
    setGoals(await apiFetch<FinancialGoalDto[]>('/goals'));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const target = tryParse(targetRaw);
    const current = tryParse(currentRaw || '0');
    if (!target || !current) return;
    await apiFetch('/goals', {
      method: 'POST',
      body: JSON.stringify({ name: name.trim(), goalType, targetAmount: target, currentAmount: current, currencyCode: ccy, targetDate }),
    });
    setName('');
    setTargetRaw('');
    await load();
  };

  const handleSimulate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!simGoal) return;
    const monthly = tryParse(simMonthly);
    if (!monthly) return;
    const res = await apiFetch<GoalSimulationResultDto>(`/goals/${simGoal.id}/simulate`, {
      method: 'POST',
      body: JSON.stringify({
        monthlyContribution: monthly,
        annualReturnAssumptionPct: simReturn,
        inflationAssumptionPct: simInflation,
        months: parseInt(simMonths, 10) || 60,
      }),
    });
    setSimResult(res);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Target className="h-5 w-5 text-primary" /> Thêm mục tiêu tài chính</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleCreate(e)} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên mục tiêu" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
            <select value={goalType} onChange={(e) => setGoalType(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm">
              <option value="EMERGENCY_FUND">Quỹ khẩn cấp</option>
              <option value="HOME">Mua nhà</option>
              <option value="EDUCATION">Học tập</option>
              <option value="RETIREMENT">Hưu trí</option>
              <option value="OTHER">Khác</option>
            </select>
            <input required value={targetRaw} onChange={(e) => setTargetRaw(e.target.value)} placeholder="Mục tiêu (VD: 500tr)" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
            <input value={currentRaw} onChange={(e) => setCurrentRaw(e.target.value)} placeholder="Hiện có" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
            <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
            <Button type="submit" size="sm" className="whitespace-nowrap"><Plus className="h-4 w-4" /> Thêm</Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {goals.map((g) => (
          <Card key={g.id}>
            <CardHeader>
              <div className="flex justify-between gap-2">
                <div>
                  <CardTitle>{g.name}</CardTitle>
                  <CardDescription>Đích: {g.targetDate} · Tiến độ {formatPercent(g.progressPct)}</CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={() => { setSimGoal(g); setSimResult(null); }}>
                  Mô phỏng
                </Button>
              </div>
            </CardHeader>
            <CardContent className="text-sm">
              <strong>{formatMoney(g.currentAmount, g.currencyCode)}</strong> / {formatMoney(g.targetAmount, g.currencyCode)}
            </CardContent>
          </Card>
        ))}
      </div>

      {simGoal && (
        <Card className="border-amber-500/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Mô phỏng kịch bản: {simGoal.name}
              <Badge variant="warning">GIẢ ĐỊNH (Hypothetical)</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={(e) => void handleSimulate(e)} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              <input value={simMonthly} onChange={(e) => setSimMonthly(e.target.value)} placeholder="Góp/tháng" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              <input value={simReturn} onChange={(e) => setSimReturn(e.target.value)} placeholder="Lợi suất giả định %/năm" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              <input value={simInflation} onChange={(e) => setSimInflation(e.target.value)} placeholder="Lạm phát %/năm" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              <input value={simMonths} onChange={(e) => setSimMonths(e.target.value)} placeholder="Số tháng" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              <Button type="submit" size="sm" className="whitespace-nowrap">Chạy giả định</Button>
            </form>
            {simResult && (
              <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-1">
                <p>Giá trị danh nghĩa dự phóng ({simResult.months} tháng): <strong>{formatMoney(simResult.projectedNominalValue, simGoal.currencyCode)}</strong></p>
                <p>Giá trị thực (đã trừ lạm phát {simResult.inflationAssumptionPct}%/năm): <strong>{formatMoney(simResult.projectedRealValue, simGoal.currencyCode)}</strong></p>
                <p>Kết quả giả định: <strong>{simResult.reachesTarget ? 'Đạt mục tiêu' : 'Chưa đạt mục tiêu'}</strong></p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
