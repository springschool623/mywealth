import type { CategoryDto, CategoryKind } from '@mywealth/shared';
import {
  AlertTriangle,
  CheckCircle2,
  FolderTree,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

function CategorySection({
  title,
  kind,
  items,
}: {
  title: string;
  kind: CategoryKind;
  items: CategoryDto[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>{title}</span>
          <Badge variant={kind === 'INCOME' ? 'default' : 'warning'}>{kind}</Badge>
        </CardTitle>
        <CardDescription>{items.length} danh mục gốc</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có danh mục nào trong nhóm này.</p>
        ) : (
          <ul className="space-y-2">
            {items.map((cat) => (
              <li key={cat.id} className="rounded-md border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">{cat.name}</span>
                  {cat.isSystem && (
                    <Badge variant="secondary" className="text-[10px]">
                      Hệ thống
                    </Badge>
                  )}
                </div>
                {cat.children.length > 0 && (
                  <ul className="mt-2 space-y-1 border-l border-border pl-3">
                    {cat.children.map((child) => (
                      <li
                        key={child.id}
                        className="flex items-center justify-between text-xs text-muted-foreground"
                      >
                        <span>{child.name}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function CategoriesPage() {
  const [tree, setTree] = useState<CategoryDto[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const [name, setName] = useState('');
  const [kind, setKind] = useState<CategoryKind>('EXPENSE');
  const [parentId, setParentId] = useState('');
  const [creating, setCreating] = useState(false);

  const loadCategories = useCallback(async () => {
    setStatus('loading');
    setErrorMsg(null);
    try {
      const data = await apiFetch<CategoryDto[]>('/categories');
      setTree(data);
      setStatus('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải danh mục thu/chi.',
      );
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const incomeItems = useMemo(() => tree.filter((c) => c.kind === 'INCOME'), [tree]);
  const expenseItems = useMemo(() => tree.filter((c) => c.kind === 'EXPENSE'), [tree]);
  const parentOptions = kind === 'INCOME' ? incomeItems : expenseItems;

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    setCreating(true);
    try {
      await apiFetch<CategoryDto>('/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          kind,
          ...(parentId ? { parentId } : {}),
        }),
      });
      setName('');
      setParentId('');
      setFeedback({ type: 'success', text: 'Đã tạo danh mục mới.' });
      await loadCategories();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo danh mục.',
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <FolderTree className="h-5 w-5 text-primary" />
            Danh mục Thu / Chi
          </h2>
          <p className="text-sm text-muted-foreground">
            Hệ thống tự khởi tạo bộ danh mục mặc định tiếng Việt ở lần truy cập đầu tiên.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadCategories()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Tải lại
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Thêm danh mục mới</CardTitle>
          <CardDescription>Danh mục con bắt buộc cùng loại (INCOME/EXPENSE) với danh mục cha.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="cat-name" className="text-sm font-medium">
                Tên danh mục
              </label>
              <input
                id="cat-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Cà phê sáng"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cat-kind" className="text-sm font-medium">
                Loại
              </label>
              <select
                id="cat-kind"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as CategoryKind);
                  setParentId('');
                }}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="EXPENSE">Chi tiêu (EXPENSE)</option>
                <option value="INCOME">Thu nhập (INCOME)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cat-parent" className="text-sm font-medium">
                Danh mục cha (tùy chọn)
              </label>
              <select
                id="cat-parent"
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">— Danh mục gốc —</option>
                {parentOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end sm:col-span-3">
              <Button type="submit" size="sm" disabled={creating}>
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Thêm danh mục
              </Button>
            </div>
          </form>

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`mt-4 flex items-start gap-2 rounded-md border p-3 text-xs ${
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
        </CardContent>
      </Card>

      {status === 'loading' && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải danh mục...
        </div>
      )}

      {status === 'error' && (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 pt-5">
            <span className="flex items-center gap-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {errorMsg}
            </span>
            <Button variant="outline" size="sm" onClick={() => void loadCategories()}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      )}

      {status === 'ready' && (
        <div className="grid gap-4 md:grid-cols-2">
          <CategorySection title="Thu nhập" kind="INCOME" items={incomeItems} />
          <CategorySection title="Chi tiêu" kind="EXPENSE" items={expenseItems} />
        </div>
      )}
    </div>
  );
}
