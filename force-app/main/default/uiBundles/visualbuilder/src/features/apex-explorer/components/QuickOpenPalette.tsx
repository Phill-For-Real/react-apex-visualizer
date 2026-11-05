/**
 * Keyboard-driven quick-open palette for jumping to any Apex class/trigger.
 * Opens with Cmd+K (Mac) or Ctrl+K (Windows/Linux).
 *
 * Uses Dialog + Input + filtered list with arrow-key navigation.
 * No additional npm dependencies - built with existing shadcn components.
 */
import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Loader2 } from 'lucide-react';
import {
  listApexClasses,
  listApexTriggers,
  searchByName,
  type ApexSourceItem,
} from '../api/apexSourceBrowserService';
import { useApexComponentLoader } from '../hooks/useApexComponentLoader';
import { cn } from '@/lib/utils';

interface CombinedItem extends ApexSourceItem {
  kind: 'Class' | 'Trigger';
}

export function QuickOpenPalette() {
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [classes, setClasses] = useState<ApexSourceItem[]>([]);
  const [triggers, setTriggers] = useState<ApexSourceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const { loadComponent } = useApexComponentLoader();

  // Fetch classes and triggers when palette opens
  useEffect(() => {
    if (!open) return;

    const fetchLists = async () => {
      setLoading(true);
      setError(null);
      try {
        const [classList, triggerList] = await Promise.all([
          listApexClasses(),
          listApexTriggers(),
        ]);
        setClasses(classList);
        setTriggers(triggerList);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    fetchLists();
  }, [open]);

  // Handle keyboard shortcut (Cmd+K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check for Cmd+K (Mac) or Ctrl+K (Windows/Linux)
      const isCmdK = (e.metaKey || e.ctrlKey) && e.key === 'k';

      if (isCmdK) {
        e.preventDefault();
        setOpen((prev) => !prev);
        setSearchTerm('');
        setSelectedIndex(0);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Focus input when palette opens
  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  // Filter using the base searchByName, then reattach the kind property
  const filteredClasses = searchByName(classes, searchTerm).map((item) => ({
    ...item,
    kind: 'Class' as const,
  }));
  const filteredTriggers = searchByName(triggers, searchTerm).map((item) => ({
    ...item,
    kind: 'Trigger' as const,
  }));

  const filtered: CombinedItem[] = [...filteredClasses, ...filteredTriggers];

  // Handle arrow key and Enter navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (filtered.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev === 0 ? (filtered.length || 1) - 1 : prev - 1));
    } else if (e.key === 'Enter' && filtered.length > 0) {
      e.preventDefault();
      const selected = filtered[selectedIndex];
      if (selected) {
        void loadComponent({
          id: selected.id,
          name: selected.name,
          type: selected.kind,
        });
        setOpen(false);
        setSearchTerm('');
        setSelectedIndex(0);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setSearchTerm('');
      setSelectedIndex(0);
    }
  };

  // Handle item click
  const handleSelectItem = (item: CombinedItem) => {
    void loadComponent({
      id: item.id,
      name: item.name,
      type: item.kind,
    });
    setOpen(false);
    setSearchTerm('');
    setSelectedIndex(0);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md p-0">
        <DialogHeader className="px-4 pt-4 pb-0">
          <DialogTitle className="text-lg">Quick Open</DialogTitle>
        </DialogHeader>

        <div className="px-4 py-3">
          <Input
            ref={inputRef}
            placeholder="Type to search classes and triggers..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            className="w-full"
          />
        </div>

        <div className="border-t">
          {loading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              <span className="text-sm text-muted-foreground">Loading...</span>
            </div>
          )}

          {error && (
            <div className="px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {!loading && !error && filtered.length === 0 && searchTerm && (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              No results found
            </div>
          )}

          {!loading && !error && filtered.length === 0 && !searchTerm && (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              {classes.length === 0 && triggers.length === 0
                ? 'No classes or triggers found'
                : 'Start typing to search...'}
            </div>
          )}

          {filtered.length > 0 && (
            <div className="max-h-96 overflow-y-auto">
              {filtered.map((item, index) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  onClick={() => handleSelectItem(item)}
                  className={cn(
                    'w-full px-4 py-2.5 text-left flex items-center justify-between transition-colors text-sm',
                    index === selectedIndex
                      ? 'bg-accent text-accent-foreground'
                      : 'hover:bg-muted'
                  )}
                >
                  <span className="font-medium truncate">{item.name}</span>
                  <span className="ml-2 text-xs text-muted-foreground flex-shrink-0">
                    {item.kind}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="border-t px-4 py-2 text-xs text-muted-foreground">
          <span className="inline-block mr-3">↑↓ Navigate</span>
          <span className="inline-block mr-3">⏎ Select</span>
          <span>Esc Close</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
