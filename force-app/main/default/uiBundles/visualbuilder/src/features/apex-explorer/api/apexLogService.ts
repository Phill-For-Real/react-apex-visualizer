/**
 * Client-side service for listing and fetching ApexLog (debug log) data for
 * the Phase 3 "runtime overlay" feature. Uses the Apex REST proxy
 * (ApexLogController) to reach ApexLog, which is Tooling API-only and not
 * reachable from this project's permitted client APIs (GraphQL/UI API) -
 * see AGENT.md's data-access convention and apexDependencyService.ts for
 * the identical pattern used in Phase 2.
 *
 * ApexLog availability can vary (no active trace flag, no permission to
 * read other users' logs, the Tooling API callout itself failing), so this
 * service mirrors ApexDependencyController's contract: the proxy always
 * responds with HTTP 200 and an `available` flag rather than a 500, and
 * these functions never throw for "no log data" - only for a genuinely
 * broken response (e.g. the REST endpoint itself unreachable).
 */
import { createDataSDK } from '@salesforce/sdk-data';

export interface ApexLogSummary {
  id: string;
  operation: string;
  status: string;
  logUserId: string;
  logLength: number | null;
  startTime: string;
  durationMilliseconds: number | null;
}

export interface ApexLogListResult {
  logs: ApexLogSummary[];
  available: boolean;
  message?: string;
}

export interface ApexLogBodyResult {
  id: string;
  body: string | null;
  available: boolean;
  message?: string;
}

const APEX_REST_BASE = '/services/apexrest/apex-log-reader';

/**
 * Fetch recent ApexLog records for the running user (newest first). Never
 * throws for "no logs available" - that is represented by `available:
 * false` in the result, not an exception. Only throws if the REST proxy
 * itself can't be reached at all.
 */
export async function listApexLogs(): Promise<ApexLogListResult> {
  try {
    const data = await createDataSDK();
    const response = await data.fetch?.(`${APEX_REST_BASE}/logs`, { method: 'GET' });

    if (!response) {
      throw new Error('No response from Apex REST endpoint');
    }

    const text = await response.text();
    return JSON.parse(text) as ApexLogListResult;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { logs: [], available: false, message: `Failed to list Apex logs: ${message}` };
  }
}

/**
 * Fetch one log's raw line-by-line body text by ID. Never throws for "log
 * body unavailable" - represented by `available: false`.
 */
export async function getApexLogBody(logId: string): Promise<ApexLogBodyResult> {
  try {
    const data = await createDataSDK();
    const response = await data.fetch?.(`${APEX_REST_BASE}/logs/${encodeURIComponent(logId)}/body`, {
      method: 'GET',
    });

    if (!response) {
      throw new Error('No response from Apex REST endpoint');
    }

    const text = await response.text();
    return JSON.parse(text) as ApexLogBodyResult;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { id: logId, body: null, available: false, message: `Failed to fetch Apex log body: ${message}` };
  }
}
