import type { PlaybookNoteDto } from '@mywealth/shared';
import { BookOpen, Pin, Plus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';

export function PlaybookPage() {
  const [notes, setNotes] = useState<PlaybookNoteDto[]>([]);
  const [title, setTitle] = useState('');
  const [noteType, setNoteType] = useState('SETUP');
  const [contentMd, setContentMd] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');

  const load = useCallback(async () => {
    const data = await apiFetch<PlaybookNoteDto[]>('/playbook/notes');
    setNotes(data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const tags = tagsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await apiFetch('/playbook/notes', {
      method: 'POST',
      body: JSON.stringify({ title: title.trim(), noteType, contentMd, tags, isPinned: false }),
    });
    setTitle('');
    setContentMd('');
    setTagsRaw('');
    await load();
  };

  const togglePin = async (note: PlaybookNoteDto) => {
    await apiFetch(`/playbook/notes/${note.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPinned: !note.isPinned }),
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            Thêm ghi chú Playbook (Markdown)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Tiêu đề setup / bài học"
                className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm sm:col-span-2"
              />
              <select
                value={noteType}
                onChange={(e) => setNoteType(e.target.value)}
                className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
              >
                <option value="SETUP">SETUP</option>
                <option value="RISK_CONCEPT">RISK_CONCEPT</option>
                <option value="MARKET_OBSERVATION">MARKET_OBSERVATION</option>
                <option value="REVIEW_SUMMARY">REVIEW_SUMMARY</option>
              </select>
            </div>
            <textarea
              required
              rows={5}
              value={contentMd}
              onChange={(e) => setContentMd(e.target.value)}
              placeholder="# Tiêu chí vào lệnh&#10;- Điều kiện 1..."
              className="w-full rounded-md border border-input bg-background p-2.5 font-mono text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="Tags cách nhau bằng dấu phẩy (VD: breakout, vnstock)"
                className="flex h-9 flex-1 rounded-md border border-input bg-background px-2.5 text-sm"
              />
              <Button type="submit" size="sm">
                <Plus className="h-4 w-4" /> Lưu ghi chú
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {notes.length === 0 ? (
          <Card className="md:col-span-2">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Chưa có ghi chú Playbook nào.
            </CardContent>
          </Card>
        ) : (
          notes.map((n) => (
            <Card key={n.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-1.5">
                      {n.isPinned && <Pin className="h-3.5 w-3.5 text-primary" />}
                      {n.title}
                    </CardTitle>
                    <CardDescription>{n.noteType}</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => void togglePin(n)}>
                    {n.isPinned ? 'Bỏ ghim' : 'Ghim'}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <pre className="whitespace-pre-wrap rounded-md bg-muted/40 p-3 font-mono text-xs">
                  {n.contentMd}
                </pre>
                <div className="flex flex-wrap gap-1">
                  {n.tags.map((t) => (
                    <Badge key={t} variant="secondary">#{t}</Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
