import type { FinancialAccountDto, ImportBatchDto } from '@mywealth/shared';
import { RotateCcw, Upload } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';

const SAMPLE_CSV = `transactionDate,type,amount,feeAmount,note
2026-12-21,EXPENSE,65000,0,Ăn sáng
2026-12-22,INCOME,500000,0,Thưởng nhỏ`;

export function ImportsPage() {
  const [accounts, setAccounts] = useState<FinancialAccountDto[]>([]);
  const [batches, setBatches] = useState<ImportBatchDto[]>([]);
  const [accountId, setAccountId] = useState('');
  const [csvContent, setCsvContent] = useState(SAMPLE_CSV);
  const [previewBatch, setPreviewBatch] = useState<ImportBatchDto | null>(null);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      apiFetch<FinancialAccountDto[]>('/financial-accounts'),
      apiFetch<ImportBatchDto[]>('/imports'),
    ]);
    setAccounts(a);
    setBatches(b);
    setAccountId((prev) => prev || a[0]?.id || '');
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePreview = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!accountId) return;
    const batch = await apiFetch<ImportBatchDto>('/imports/preview', {
      method: 'POST',
      body: JSON.stringify({ accountId, filename: 'paste-import.csv', csvContent }),
    });
    setPreviewBatch(batch);
    await load();
  };

  const handleCommit = async (batchId: string) => {
    await apiFetch(`/imports/${batchId}/commit`, { method: 'POST' });
    setPreviewBatch(null);
    await load();
  };

  const handleRollback = async (batchId: string) => {
    await apiFetch(`/imports/${batchId}/rollback`, { method: 'POST' });
    await load();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Upload className="h-5 w-5 text-primary" /> Import CSV giao dịch (Preview → Commit → Rollback)</CardTitle>
          <CardDescription>Định dạng: <code>transactionDate,type,amount,feeAmount,note</code>. Tự động phát hiện trùng bằng SHA-256 fingerprint.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handlePreview(e)} className="space-y-3">
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="flex h-9 w-full max-w-sm rounded-md border border-input bg-background px-2.5 text-sm">
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currencyCode})</option>)}
            </select>
            <textarea rows={5} value={csvContent} onChange={(e) => setCsvContent(e.target.value)} className="w-full rounded-md border border-input bg-background p-2.5 font-mono text-xs" />
            <Button type="submit" size="sm">Xem trước (Preview)</Button>
          </form>
        </CardContent>
      </Card>

      {previewBatch && (
        <Card className="border-primary/40">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Xem trước Batch: {previewBatch.filename}</CardTitle>
              <CardDescription>Tổng {previewBatch.totalRows} dòng · Trùng {previewBatch.skippedRows} dòng sẽ bị bỏ qua.</CardDescription>
            </div>
            <Button size="sm" onClick={() => void handleCommit(previewBatch.id)}>Xác nhận Commit</Button>
          </CardHeader>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Lịch sử Import ({batches.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {batches.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-xs">
              <div>
                <strong>{b.filename}</strong> · <Badge variant="secondary">{b.status}</Badge> · Nhập {b.importedRows}/{b.totalRows} (bỏ qua {b.skippedRows})
              </div>
              {b.status === 'COMMITTED' && (
                <Button variant="outline" size="sm" onClick={() => void handleRollback(b.id)}>
                  <RotateCcw className="h-3.5 w-3.5" /> Rollback
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
