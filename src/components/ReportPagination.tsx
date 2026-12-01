import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { REPORT_PAGE_SIZE } from '@/lib/reporting';

export default function ReportPagination({ count, page, onChange }: { count: number; page: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(count / REPORT_PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  if (pages <= 1) return null;
  return <div className="flex items-center justify-end gap-2 py-3 text-sm text-muted-foreground">
    <span>{current} / {pages} · {count} rows</span>
    <Button variant="outline" size="icon" aria-label="Previous page" disabled={current === 1} onClick={() => onChange(current - 1)}><ChevronLeft className="h-4 w-4" /></Button>
    <Button variant="outline" size="icon" aria-label="Next page" disabled={current === pages} onClick={() => onChange(current + 1)}><ChevronRight className="h-4 w-4" /></Button>
  </div>;
}