import {
  formatMoney,
  parseShorthandAmount,
  type HoldingDto,
  type InstrumentDto,
  type PortfolioDto,
} from '@mywealth/shared';
import { Briefcase, Plus, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function tryParse(raw: string): string | null {
  try {
    return parseShorthandAmount(raw);
  } catch {
    return null;
  }
}

export function InvestmentsPage() {
  const [portfolios, setPortfolios] = useState<PortfolioDto[]>([]);
  const [instruments, setInstruments] = useState<InstrumentDto[]>([]);
  const [selectedPortfolioId, setSelectedPortfolioId] = useState('');
  const [holdings, setHoldings] = useState<HoldingDto[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [pfName, setPfName] = useState('');
  const [pfCcy, setPfCcy] = useState('VND');
  const [instSymbol, setInstSymbol] = useState('');
  const [instName, setInstName] = useState('');
  const [instClass, setInstClass] = useState('STOCK');
  const [instCcy, setInstCcy] = useState('VND');

  const [txnInstId, setTxnInstId] = useState('');
  const [txnType, setTxnType] = useState<'BUY' | 'SELL' | 'DIVIDEND'>('BUY');
  const [txnQty, setTxnQty] = useState('');
  const [txnPrice, setTxnPrice] = useState('');
  const [txnFee, setTxnFee] = useState('0');
  const [txnDate, setTxnDate] = useState(todayIso());

  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const loadBase = useCallback(async () => {
    const [p, i] = await Promise.all([
      apiFetch<PortfolioDto[]>('/portfolios'),
      apiFetch<InstrumentDto[]>('/instruments'),
    ]);
    setPortfolios(p);
    setInstruments(i);
    setSelectedPortfolioId((prev) => prev || p[0]?.id || '');
    setTxnInstId((prev) => prev || i[0]?.id || '');
  }, []);

  const loadHoldings = useCallback(async (pfId: string) => {
    if (!pfId) return;
    const h = await apiFetch<HoldingDto[]>(`/portfolios/${pfId}/holdings`);
    setHoldings(h);
  }, []);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  useEffect(() => {
    void loadHoldings(selectedPortfolioId);
  }, [selectedPortfolioId, loadHoldings]);

  const handleCreatePortfolio = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await apiFetch('/portfolios', {
      method: 'POST',
      body: JSON.stringify({ name: pfName.trim(), baseCurrency: pfCcy }),
    });
    setPfName('');
    setFeedback('Đã tạo danh mục đầu tư dài hạn (phương pháp giá vốn WAC).');
    await loadBase();
  };

  const handleCreateInstrument = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await apiFetch('/instruments', {
      method: 'POST',
      body: JSON.stringify({
        symbol: instSymbol.trim().toUpperCase(),
        name: instName.trim(),
        assetClass: instClass,
        currencyCode: instCcy,
      }),
    });
    setInstSymbol('');
    setInstName('');
    setFeedback('Đã thêm mã tài sản.');
    await loadBase();
  };

  const handleAddTxn = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedPortfolioId || !txnInstId) return;
    const qty = tryParse(txnQty || '0');
    const price = tryParse(txnPrice || '0');
    const fee = tryParse(txnFee || '0');
    if (!qty || !price || !fee) return;
    await apiFetch('/investment-transactions', {
      method: 'POST',
      body: JSON.stringify({
        portfolioId: selectedPortfolioId,
        instrumentId: txnInstId,
        txnType,
        quantity: qty,
        unitPrice: price,
        feeAmount: fee,
        currencyCode: instruments.find((i) => i.id === txnInstId)?.currencyCode ?? 'VND',
        txnDate,
      }),
    });
    setTxnQty('');
    setTxnPrice('');
    setTxnFee('0');
    setFeedback('Đã ghi giao dịch đầu tư & tính lại giá vốn WAC.');
    await loadHoldings(selectedPortfolioId);
  };

  const handleBatchPrices = async () => {
    const items = Object.entries(priceDrafts)
      .filter(([, v]) => Boolean(tryParse(v)))
      .map(([instrumentId, v]) => ({ instrumentId, price: tryParse(v)! }));
    if (items.length === 0) return;
    await apiFetch('/instruments/prices/batch', {
      method: 'POST',
      body: JSON.stringify({ priceDate: todayIso(), items }),
    });
    setPriceDrafts({});
    setFeedback('Đã cập nhật giá hàng loạt (Batch Price Update) và tính lại Unrealized P&L.');
    await loadBase();
    await loadHoldings(selectedPortfolioId);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Briefcase className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Danh mục đầu tư dài hạn (WAC)</h2>
          <Badge variant="secondary">Tự động cộng vào Net Worth SSOT</Badge>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadBase()}>
          <RefreshCw className="h-3.5 w-3.5" /> Làm mới
        </Button>
      </div>

      {feedback && (
        <div className="rounded-md border border-primary/40 bg-primary/10 p-3 text-xs text-primary">
          {feedback}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Tạo danh mục</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreatePortfolio(e)} className="flex flex-wrap gap-2">
              <input required value={pfName} onChange={(e) => setPfName(e.target.value)} placeholder="Tên danh mục (VD: Cổ phiếu dài hạn)" className="flex h-9 flex-1 rounded-md border border-input bg-background px-2.5 text-sm" />
              <select value={pfCcy} onChange={(e) => setPfCcy(e.target.value)} className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm">
                <option value="VND">VND</option>
                <option value="USD">USD</option>
              </select>
              <Button type="submit" size="sm"><Plus className="h-4 w-4" /> Tạo</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Thêm mã tài sản</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreateInstrument(e)} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <input required value={instSymbol} onChange={(e) => setInstSymbol(e.target.value)} placeholder="Mã (VCB)" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              <input required value={instName} onChange={(e) => setInstName(e.target.value)} placeholder="Tên mã" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              <select value={instClass} onChange={(e) => setInstClass(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm">
                <option value="STOCK">STOCK</option>
                <option value="ETF">ETF</option>
                <option value="MUTUAL_FUND">FUND</option>
                <option value="CRYPTO">CRYPTO</option>
              </select>
              <div className="flex min-w-0 gap-1">
                <select value={instCcy} onChange={(e) => setInstCcy(e.target.value)} className="flex h-9 w-20 shrink-0 rounded-md border border-input bg-background px-2 text-sm">
                  <option value="VND">VND</option>
                  <option value="USD">USD</option>
                </select>
                <Button type="submit" size="sm" className="flex-1 whitespace-nowrap">Thêm</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ghi giao dịch (BUY / SELL / DIVIDEND)</CardTitle>
          <CardDescription>Đang chọn danh mục:</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleAddTxn(e)} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <select value={selectedPortfolioId} onChange={(e) => setSelectedPortfolioId(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm">
              {portfolios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select value={txnInstId} onChange={(e) => setTxnInstId(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm">
              {instruments.map((i) => <option key={i.id} value={i.id}>{i.symbol}</option>)}
            </select>
            <select value={txnType} onChange={(e) => setTxnType(e.target.value as 'BUY' | 'SELL' | 'DIVIDEND')} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm">
              <option value="BUY">BUY</option>
              <option value="SELL">SELL</option>
              <option value="DIVIDEND">DIVIDEND</option>
            </select>
            <input value={txnQty} onChange={(e) => setTxnQty(e.target.value)} placeholder="KL" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
            <input value={txnPrice} onChange={(e) => setTxnPrice(e.target.value)} placeholder="Giá / Cổ tức" className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
            <Button type="submit" size="sm" className="whitespace-nowrap">Lưu giao dịch</Button>
          </form>
        </CardContent>
      </Card>

      {instruments.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Batch Price Update</CardTitle>
            <Button size="sm" variant="outline" onClick={() => void handleBatchPrices()}>Lưu bảng giá</Button>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {instruments.map((i) => (
              <div key={i.id} className="flex min-w-0 items-center gap-2 rounded-md border border-border p-2 text-xs">
                <span className="w-14 shrink-0 font-semibold">{i.symbol}</span>
                <input
                  value={priceDrafts[i.id] ?? ''}
                  onChange={(e) => setPriceDrafts((prev) => ({ ...prev, [i.id]: e.target.value }))}
                  placeholder={i.latestPrice ?? 'Giá mới'}
                  className="flex h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Nắm giữ hiện tại (WAC Holdings)</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {holdings.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Chưa có vị thế nắm giữ nào.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-border bg-muted/40 text-left">
                <tr>
                  <th className="p-3">Mã</th>
                  <th className="p-3 text-right">KL</th>
                  <th className="p-3 text-right">Giá vốn TB</th>
                  <th className="p-3 text-right">Giá hiện tại</th>
                  <th className="p-3 text-right">Giá trị TT</th>
                  <th className="p-3 text-right">Unrealized</th>
                  <th className="p-3 text-right">Realized</th>
                  <th className="p-3">Nguồn / Ngày giá</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {holdings.map((h) => (
                  <tr key={h.instrumentId}>
                    <td className="p-3 font-semibold">{h.symbol}</td>
                    <td className="p-3 text-right">{h.quantity}</td>
                    <td className="p-3 text-right">{formatMoney(h.avgCost, h.currencyCode)}</td>
                    <td className="p-3 text-right">{formatMoney(h.latestPrice, h.currencyCode)}</td>
                    <td className="p-3 text-right font-semibold">{formatMoney(h.marketValue, h.currencyCode)}</td>
                    <td className="p-3 text-right">{formatMoney(h.unrealizedPnl, h.currencyCode)}</td>
                    <td className="p-3 text-right">{formatMoney(h.realizedPnlCum, h.currencyCode)}</td>
                    <td className="p-3">{h.priceSource} · {h.priceAsOf}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
