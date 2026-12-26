import {
  formatMoney,
  parseShorthandAmount,
  type AssetDto,
  type AssetType,
  type AuditLogDto,
  type FxRateDto,
  type LiabilityDto,
  type LiabilityType,
} from '@mywealth/shared';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Gem,
  Globe,
  History,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

type TabId = 'assets' | 'liabilities' | 'fx' | 'audit';

const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  GOLD_COMMODITY: 'Vàng / Hàng hóa',
  REAL_ESTATE: 'Bất động sản',
  VEHICLE: 'Phương tiện',
  OTHER: 'Tài sản khác',
};

const LIABILITY_TYPE_LABELS: Record<LiabilityType, string> = {
  CREDIT_CARD: 'Thẻ tín dụng',
  PERSONAL_LOAN: 'Vay cá nhân',
  MORTGAGE: 'Vay mua nhà',
  OTHER: 'Nợ khác',
};

const CURRENCIES = ['VND', 'USD', 'EUR', 'SGD', 'JPY'] as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function tryParse(raw: string): string | null {
  try {
    return parseShorthandAmount(raw);
  } catch {
    return null;
  }
}

export function AssetsLiabilitiesPage() {
  const [tab, setTab] = useState<TabId>('assets');
  const [assets, setAssets] = useState<AssetDto[]>([]);
  const [liabilities, setLiabilities] = useState<LiabilityDto[]>([]);
  const [fxRates, setFxRates] = useState<FxRateDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Asset form
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('GOLD_COMMODITY');
  const [assetCcy, setAssetCcy] = useState('VND');
  const [assetValRaw, setAssetValRaw] = useState('');
  const [assetValDate, setAssetValDate] = useState(todayIso());
  const [assetNote, setAssetNote] = useState('');
  const [savingAsset, setSavingAsset] = useState(false);

  // Add valuation panel
  const [revalueAsset, setRevalueAsset] = useState<AssetDto | null>(null);
  const [newValRaw, setNewValRaw] = useState('');
  const [newValDate, setNewValDate] = useState(todayIso());
  const [newValNote, setNewValNote] = useState('');
  const [savingVal, setSavingVal] = useState(false);

  // Liability form
  const [liabName, setLiabName] = useState('');
  const [liabType, setLiabType] = useState<LiabilityType>('CREDIT_CARD');
  const [liabCcy, setLiabCcy] = useState('VND');
  const [liabBalRaw, setLiabBalRaw] = useState('');
  const [liabRate, setLiabRate] = useState('');
  const [liabAsOf, setLiabAsOf] = useState(todayIso());
  const [savingLiab, setSavingLiab] = useState(false);

  // Edit liability
  const [editLiab, setEditLiab] = useState<LiabilityDto | null>(null);
  const [editLiabBalRaw, setEditLiabBalRaw] = useState('');
  const [editLiabAsOf, setEditLiabAsOf] = useState(todayIso());
  const [savingEditLiab, setSavingEditLiab] = useState(false);

  // FX rate form
  const [fxBase, setFxBase] = useState('USD');
  const [fxQuote, setFxQuote] = useState('VND');
  const [fxRateRaw, setFxRateRaw] = useState('');
  const [fxDate, setFxDate] = useState(todayIso());
  const [savingFx, setSavingFx] = useState(false);

  // Delete confirmation
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'asset' | 'liability';
    id: string;
    name: string;
  } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setStatus('loading');
    setErrorMsg(null);
    try {
      const [a, l, fx, audit] = await Promise.all([
        apiFetch<AssetDto[]>('/assets'),
        apiFetch<LiabilityDto[]>('/liabilities'),
        apiFetch<FxRateDto[]>('/fx-rates'),
        apiFetch<AuditLogDto[]>('/audit-logs'),
      ]);
      setAssets(a);
      setLiabilities(l);
      setFxRates(fx);
      setAuditLogs(audit);
      setStatus('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải dữ liệu Tài sản & Nợ.',
      );
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateAsset = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    const valParsed = assetValRaw ? tryParse(assetValRaw) : null;
    if (assetValRaw && !valParsed) {
      setFeedback({ type: 'error', text: 'Giá trị định giá không hợp lệ (ví dụ: 20tr).' });
      return;
    }

    setSavingAsset(true);
    try {
      await apiFetch<AssetDto>('/assets', {
        method: 'POST',
        body: JSON.stringify({
          name: assetName.trim(),
          assetType,
          currencyCode: assetCcy,
          ...(assetNote.trim() ? { liquidityNote: assetNote.trim() } : {}),
          ...(valParsed
            ? { initialValuation: { value: valParsed, valuationDate: assetValDate } }
            : {}),
        }),
      });
      setAssetName('');
      setAssetValRaw('');
      setAssetNote('');
      setFeedback({ type: 'success', text: 'Đã thêm tài sản thủ công và ghi audit_logs.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể thêm tài sản.',
      });
    } finally {
      setSavingAsset(false);
    }
  };

  const handleAddValuation = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!revalueAsset) return;
    const parsed = tryParse(newValRaw);
    if (!parsed) {
      setFeedback({ type: 'error', text: 'Giá trị định giá mới không hợp lệ.' });
      return;
    }

    setSavingVal(true);
    try {
      await apiFetch<AssetDto>(`/assets/${revalueAsset.id}/valuations`, {
        method: 'POST',
        body: JSON.stringify({
          valuationDate: newValDate,
          value: parsed,
          ...(newValNote.trim() ? { note: newValNote.trim() } : {}),
        }),
      });
      setRevalueAsset(null);
      setNewValRaw('');
      setNewValNote('');
      setFeedback({ type: 'success', text: 'Đã thêm mốc định giá MANUAL mới.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật định giá.',
      });
    } finally {
      setSavingVal(false);
    }
  };

  const handleCreateLiability = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    const balParsed = tryParse(liabBalRaw);
    if (!balParsed) {
      setFeedback({ type: 'error', text: 'Dư nợ không hợp lệ (ví dụ: 5tr).' });
      return;
    }

    setSavingLiab(true);
    try {
      await apiFetch<LiabilityDto>('/liabilities', {
        method: 'POST',
        body: JSON.stringify({
          name: liabName.trim(),
          liabilityType: liabType,
          currencyCode: liabCcy,
          currentBalance: balParsed,
          ...(liabRate.trim() ? { interestRatePct: liabRate.trim() } : {}),
          asOfDate: liabAsOf,
        }),
      });
      setLiabName('');
      setLiabBalRaw('');
      setLiabRate('');
      setFeedback({ type: 'success', text: 'Đã thêm khoản nợ và ghi audit_logs.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể thêm khoản nợ.',
      });
    } finally {
      setSavingLiab(false);
    }
  };

  const handleEditLiability = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editLiab) return;
    const balParsed = tryParse(editLiabBalRaw);
    if (!balParsed) {
      setFeedback({ type: 'error', text: 'Dư nợ mới không hợp lệ.' });
      return;
    }

    setSavingEditLiab(true);
    try {
      await apiFetch<LiabilityDto>(`/liabilities/${editLiab.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          currentBalance: balParsed,
          asOfDate: editLiabAsOf,
        }),
      });
      setEditLiab(null);
      setFeedback({ type: 'success', text: 'Đã cập nhật dư nợ và ghi audit_logs.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật dư nợ.',
      });
    } finally {
      setSavingEditLiab(false);
    }
  };

  const handleCreateFx = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    if (fxBase === fxQuote) {
      setFeedback({ type: 'error', text: 'Hai đồng tiền phải khác nhau.' });
      return;
    }
    const rateParsed = tryParse(fxRateRaw);
    if (!rateParsed || rateParsed === '0') {
      setFeedback({ type: 'error', text: 'Tỷ giá phải lớn hơn 0.' });
      return;
    }

    setSavingFx(true);
    try {
      await apiFetch<FxRateDto>('/fx-rates', {
        method: 'POST',
        body: JSON.stringify({
          baseCurrency: fxBase,
          quoteCurrency: fxQuote,
          rate: rateParsed,
          effectiveDate: fxDate,
        }),
      });
      setFxRateRaw('');
      setFeedback({ type: 'success', text: `Đã lưu tỷ giá ${fxBase}/${fxQuote}.` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể lưu tỷ giá.',
      });
    } finally {
      setSavingFx(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeletingBusy(true);
    try {
      const endpoint =
        pendingDelete.kind === 'asset'
          ? `/assets/${pendingDelete.id}`
          : `/liabilities/${pendingDelete.id}`;
      await apiFetch(endpoint, { method: 'DELETE' });
      setPendingDelete(null);
      setFeedback({ type: 'success', text: 'Đã xóa mềm bản ghi và ghi audit_logs.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể xóa bản ghi.',
      });
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap rounded-md bg-muted p-1">
          {(
            [
              { id: 'assets', label: 'Tài sản thủ công', icon: Gem },
              { id: 'liabilities', label: 'Nợ phải trả', icon: CreditCard },
              { id: 'fx', label: 'Tỷ giá FX', icon: Globe },
              { id: 'audit', label: 'Lịch sử Audit', icon: History },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setFeedback(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === item.id
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <Button variant="outline" size="sm" onClick={() => void loadAll()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Làm mới
        </Button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2 rounded-md border p-3 text-xs ${
            feedback.type === 'error'
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : 'border-primary/40 bg-primary/10 text-primary'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {pendingDelete && (
        <Card className="border-destructive/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" />
              Xác nhận xóa mềm
            </CardTitle>
            <CardDescription>
              Bạn có chắc muốn xóa mềm <strong>{pendingDelete.name}</strong>? Lịch sử sẽ vẫn được
              lưu trong bảng <code>audit_logs</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setPendingDelete(null)}>
              Hủy
            </Button>
            <Button
              size="sm"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deletingBusy}
              onClick={() => void confirmDelete()}
            >
              {deletingBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              Xác nhận xóa
            </Button>
          </CardContent>
        </Card>
      )}

      {status === 'loading' && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải dữ liệu...
        </div>
      )}

      {status === 'error' && (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 pt-5">
            <span className="flex items-center gap-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {errorMsg}
            </span>
            <Button variant="outline" size="sm" onClick={() => void loadAll()}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      )}

      {status === 'ready' && tab === 'assets' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Chống đếm trùng (Net Worth SSOT):</strong> KHÔNG nhập lại tiền mặt / tiền gửi
              ngân hàng tại đây (tiền mặt chỉ nằm ở mục <strong>Tài khoản</strong>). Tài sản thủ
              công luôn gắn nhãn <code>MANUAL (Ước tính)</code>.
            </span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Thêm tài sản thủ công</CardTitle>
              <CardDescription>Chỉ dành cho vàng vật chất, bất động sản, phương tiện, tài sản khác.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateAsset(e)} className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="Tên tài sản (VD: Vàng SJC 2 chỉ)"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <select
                  value={assetType}
                  onChange={(e) => setAssetType(e.target.value as AssetType)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {Object.entries(ASSET_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  value={assetCcy}
                  onChange={(e) => setAssetCcy(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  value={assetValRaw}
                  onChange={(e) => setAssetValRaw(e.target.value)}
                  placeholder="Định giá ban đầu (VD: 20tr)"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  type="date"
                  value={assetValDate}
                  onChange={(e) => setAssetValDate(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={assetNote}
                  onChange={(e) => setAssetNote(e.target.value)}
                  placeholder="Ghi chú thanh khoản"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <div className="flex justify-end sm:col-span-3">
                  <Button type="submit" size="sm" disabled={savingAsset}>
                    {savingAsset ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    Thêm tài sản
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {revalueAsset && (
            <Card className="border-primary/40">
              <CardHeader>
                <CardTitle>Cập nhật định giá: {revalueAsset.name}</CardTitle>
                <CardDescription>Thêm mốc định giá lịch sử mới (`source = MANUAL`).</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleAddValuation(e)} className="grid gap-3 sm:grid-cols-3">
                  <input
                    required
                    value={newValRaw}
                    onChange={(e) => setNewValRaw(e.target.value)}
                    placeholder={`Giá trị (${revalueAsset.currencyCode})`}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  />
                  <input
                    type="date"
                    required
                    value={newValDate}
                    onChange={(e) => setNewValDate(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  />
                  <input
                    value={newValNote}
                    onChange={(e) => setNewValNote(e.target.value)}
                    placeholder="Ghi chú"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  />
                  <div className="flex justify-end gap-2 sm:col-span-3">
                    <Button type="button" variant="outline" size="sm" onClick={() => setRevalueAsset(null)}>
                      Hủy
                    </Button>
                    <Button type="submit" size="sm" disabled={savingVal}>
                      {savingVal && <Loader2 className="h-4 w-4 animate-spin" />}
                      Lưu mốc định giá
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {assets.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Chưa có tài sản thủ công nào.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {assets.map((asset) => (
                <Card key={asset.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle>{asset.name}</CardTitle>
                        <CardDescription>{ASSET_TYPE_LABELS[asset.assetType]}</CardDescription>
                      </div>
                      <Badge variant="warning">MANUAL (Ước tính)</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-2xl font-bold">
                      {asset.latestValuation !== null
                        ? formatMoney(asset.latestValuation, asset.currencyCode)
                        : 'Chưa định giá'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Ngày định giá: {asset.latestValuationDate ?? '—'} · Số mốc lịch sử:{' '}
                      {asset.valuations.length}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setRevalueAsset(asset);
                          setNewValRaw(asset.latestValuation ?? '');
                          setNewValDate(todayIso());
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Định giá lại
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setPendingDelete({ kind: 'asset', id: asset.id, name: asset.name })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        Xóa
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {status === 'ready' && tab === 'liabilities' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Thêm khoản nợ mới</CardTitle>
              <CardDescription>Dư nợ gốc được trừ trực tiếp vào công thức Net Worth SSOT.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateLiability(e)} className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  value={liabName}
                  onChange={(e) => setLiabName(e.target.value)}
                  placeholder="Tên khoản nợ (VD: Thẻ tín dụng)"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <select
                  value={liabType}
                  onChange={(e) => setLiabType(e.target.value as LiabilityType)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {Object.entries(LIABILITY_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  value={liabCcy}
                  onChange={(e) => setLiabCcy(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={liabBalRaw}
                  onChange={(e) => setLiabBalRaw(e.target.value)}
                  placeholder="Dư nợ hiện tại (VD: 5tr)"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={liabRate}
                  onChange={(e) => setLiabRate(e.target.value)}
                  placeholder="Lãi suất %/năm (tùy chọn)"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  type="date"
                  required
                  value={liabAsOf}
                  onChange={(e) => setLiabAsOf(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <div className="flex justify-end sm:col-span-3">
                  <Button type="submit" size="sm" disabled={savingLiab}>
                    {savingLiab ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    Thêm khoản nợ
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {editLiab && (
            <Card className="border-primary/40">
              <CardHeader>
                <CardTitle>Cập nhật dư nợ: {editLiab.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleEditLiability(e)} className="grid gap-3 sm:grid-cols-2">
                  <input
                    required
                    value={editLiabBalRaw}
                    onChange={(e) => setEditLiabBalRaw(e.target.value)}
                    placeholder="Dư nợ mới"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  />
                  <input
                    type="date"
                    required
                    value={editLiabAsOf}
                    onChange={(e) => setEditLiabAsOf(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  />
                  <div className="flex justify-end gap-2 sm:col-span-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setEditLiab(null)}>
                      Hủy
                    </Button>
                    <Button type="submit" size="sm" disabled={savingEditLiab}>
                      {savingEditLiab && <Loader2 className="h-4 w-4 animate-spin" />}
                      Lưu dư nợ
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {liabilities.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Chưa có khoản nợ nào.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {liabilities.map((liab) => (
                <Card key={liab.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle>{liab.name}</CardTitle>
                        <CardDescription>{LIABILITY_TYPE_LABELS[liab.liabilityType]}</CardDescription>
                      </div>
                      <Badge variant="destructive">NỢ</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-2xl font-bold text-destructive">
                      {formatMoney(liab.currentBalance, liab.currencyCode)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Chốt ngày: {liab.asOfDate}
                      {liab.interestRatePct ? ` · Lãi suất: ${liab.interestRatePct}%` : ''} · Nguồn: MANUAL
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditLiab(liab);
                          setEditLiabBalRaw(liab.currentBalance);
                          setEditLiabAsOf(todayIso());
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Cập nhật dư nợ
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setPendingDelete({ kind: 'liability', id: liab.id, name: liab.name })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        Xóa
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {status === 'ready' && tab === 'fx' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Thêm tỷ giá quy đổi (`fx_rates`)</CardTitle>
              <CardDescription>
                Dùng cho tính toán đa tiền tệ ở Dashboard Net Worth. Hệ thống tuyệt đối không tự gán
                tỷ giá = 1 khi thiếu dữ liệu.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateFx(e)} className="grid gap-3 sm:grid-cols-5">
                <select
                  value={fxBase}
                  onChange={(e) => setFxBase(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={fxQuote}
                  onChange={(e) => setFxQuote(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={fxRateRaw}
                  onChange={(e) => setFxRateRaw(e.target.value)}
                  placeholder="Tỷ giá (VD: 25400)"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  type="date"
                  required
                  value={fxDate}
                  onChange={(e) => setFxDate(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <Button type="submit" size="sm" className="h-9" disabled={savingFx}>
                  {savingFx ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Lưu tỷ giá
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="overflow-x-auto p-0">
              {fxRates.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Chưa có tỷ giá FX nào.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="p-3">Cặp tiền</th>
                      <th className="p-3 text-right">Tỷ giá</th>
                      <th className="p-3">Ngày hiệu lực</th>
                      <th className="p-3">Nguồn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {fxRates.map((fx) => (
                      <tr key={fx.id}>
                        <td className="p-3 font-medium">
                          1 {fx.baseCurrency} = {fx.quoteCurrency}
                        </td>
                        <td className="p-3 text-right font-semibold">{fx.rate}</td>
                        <td className="p-3 text-xs">{fx.effectiveDate}</td>
                        <td className="p-3">
                          <Badge variant="secondary">{fx.source}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {status === 'ready' && tab === 'audit' && (
        <Card>
          <CardHeader>
            <CardTitle>Lịch sử kiểm toán (`audit_logs`)</CardTitle>
            <CardDescription>50 thay đổi gần nhất (bất biến — chỉ INSERT).</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {auditLogs.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Chưa có bản ghi kiểm toán nào.
              </p>
            ) : (
              <table className="w-full text-xs">
                <thead className="border-b border-border bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th className="p-3">Thời gian</th>
                    <th className="p-3">Hành động</th>
                    <th className="p-3">Thực thể</th>
                    <th className="p-3">Chi tiết (before → after)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="align-top">
                      <td className="whitespace-nowrap p-3">
                        {new Date(log.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="p-3">
                        <Badge variant="secondary">{log.action}</Badge>
                      </td>
                      <td className="p-3">{log.entityType}</td>
                      <td className="max-w-md break-all p-3 font-mono text-[11px] text-muted-foreground">
                        {log.afterState ? JSON.stringify(log.afterState) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
