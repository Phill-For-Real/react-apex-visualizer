/**
 * UI component for browsing recent ApexLog records and selecting one to
 * overlay onto the currently-viewed diagram (Phase 3 "runtime overlay").
 * Modeled on ApexSourceBrowser.tsx's list+select pattern, but simpler:
 * logs don't need search, just a recency-sorted list with operation,
 * duration, and status shown (ApexLog query is already ORDER BY StartTime
 * DESC - see ApexLogController.listLogs).
 */
import { useEffect, useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, Loader2 } from 'lucide-react';
import { listApexLogs, type ApexLogSummary } from '../api/apexLogService';
import { useRuntimeOverlay } from '../hooks/useRuntimeOverlay';
import { useExplorerStore } from '../store/explorerStore';

const STATUS_BADGE_VARIANT: Record<string, 'default' | 'destructive' | 'secondary'> = {
  Success: 'default',
  Error: 'destructive',
};

function formatDuration(ms: number | null): string {
  if (ms == null) return '—';
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
}

function formatStartTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

export function ApexLogPicker() {
  const [logs, setLogs] = useState<ApexLogSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listUnavailableMessage, setListUnavailableMessage] = useState<string | null>(null);

  const { applyLog, loading: applyingLog } = useRuntimeOverlay();
  const activeTraceId = useExplorerStore((state) => state.activeTraceId);
  const runtimeOverlayStatus = useExplorerStore((state) => state.runtimeOverlayStatus);
  const runtimeOverlayMessage = useExplorerStore((state) => state.runtimeOverlayMessage);
  const graphHasNodes = useExplorerStore((state) => state.graph.nodes.length > 0);

  const loadLogList = async () => {
    setLoadingList(true);
    setListUnavailableMessage(null);
    try {
      const result = await listApexLogs();
      if (result.available) {
        setLogs(result.logs);
      } else {
        setLogs([]);
        setListUnavailableMessage(result.message ?? 'No log data available for this org.');
      }
    } catch (error) {
      // listApexLogs() is contracted to never throw (see apexLogService.ts),
      // but guard anyway so a genuinely unexpected failure still degrades
      // to a visible notice instead of an unhandled rejection / blank page.
      setLogs([]);
      const message = error instanceof Error ? error.message : String(error);
      setListUnavailableMessage(`No log data available for this org: ${message}`);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadLogList();
  }, []);

  const handleSelectLog = (log: ApexLogSummary) => {
    void applyLog(log.id);
  };

  const isBusy = loadingList || applyingLog;

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Overlay a Debug Log</CardTitle>
        <CardDescription>
          Pick a recent ApexLog for a transaction that exercises this diagram to overlay actual loop
          iteration counts, SOQL/DML row counts and elapsed time, and async hand-offs onto the nodes above.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!graphHasNodes && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Load a component first</AlertTitle>
            <AlertDescription>
              Overlaying a trace requires a diagram already on screen - paste source or browse the org above.
            </AlertDescription>
          </Alert>
        )}

        {runtimeOverlayStatus === 'unavailable' && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Runtime overlay unavailable</AlertTitle>
            <AlertDescription>
              {runtimeOverlayMessage ?? 'The selected log could not be applied to this diagram.'}
            </AlertDescription>
          </Alert>
        )}

        {listUnavailableMessage && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>No log data available</AlertTitle>
            <AlertDescription>{listUnavailableMessage}</AlertDescription>
          </Alert>
        )}

        {loadingList && logs.length === 0 && !listUnavailableMessage ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="ml-2 text-gray-600">Loading recent debug logs…</span>
          </div>
        ) : logs.length === 0 ? (
          !listUnavailableMessage && (
            <div className="text-center py-6 text-gray-500">
              No debug logs found. Enable a trace flag on your user in Setup, perform the transaction you
              want to inspect, then refresh this list.
            </div>
          )
        ) : (
          <div className="max-h-96 overflow-y-auto border rounded-md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Operation</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow
                    key={log.id}
                    className={log.id === activeTraceId ? 'bg-blue-50' : undefined}
                  >
                    <TableCell className="font-mono text-xs">{log.operation}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE_VARIANT[log.status] ?? 'secondary'}>{log.status}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">{formatDuration(log.durationMilliseconds)}</TableCell>
                    <TableCell className="text-xs text-gray-500">{formatStartTime(log.startTime)}</TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant={log.id === activeTraceId ? 'secondary' : 'outline'}
                        disabled={isBusy || !graphHasNodes}
                        onClick={() => handleSelectLog(log)}
                      >
                        {applyingLog && activeTraceId === log.id ? 'Applying…' : 'Overlay'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <Button variant="outline" size="sm" onClick={loadLogList} disabled={isBusy}>
          Refresh
        </Button>
      </CardContent>
    </Card>
  );
}
