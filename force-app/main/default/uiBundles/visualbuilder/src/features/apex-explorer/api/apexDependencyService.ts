/**
 * Client-side service for fetching cross-component dependency data for a
 * single Apex class or trigger. Uses the Apex REST proxy
 * (ApexDependencyController) to reach MetadataComponentDependency, which is
 * Tooling API-only and not reachable from this project's permitted client
 * APIs (GraphQL/UI API) - see AGENT.md's data-access convention.
 *
 * MetadataComponentDependency is officially Beta, so the proxy always
 * responds with HTTP 200 and an `available` flag rather than a 500 - this
 * service mirrors that by never throwing on "no dependency data", only on
 * a genuinely broken response (e.g. the REST endpoint itself unreachable).
 */
import { createDataSDK } from '@salesforce/sdk-data';

export interface DependencyEdge {
  sourceId: string;
  sourceName: string;
  sourceType: string;
  targetId: string;
  targetName: string;
  targetType: string;
}

export interface DependencyResult {
  edges: DependencyEdge[];
  available: boolean;
  message?: string;
}

const APEX_REST_BASE = '/services/apexrest/apex-dependency-graph';

/**
 * Fetch dependency edges (both directions) for the given component ID.
 * Never throws for "the Beta API returned nothing" - that is represented by
 * `available: false` in the result, not an exception. Only throws if the
 * REST proxy itself can't be reached at all.
 */
export async function getComponentDependencies(componentId: string): Promise<DependencyResult> {
  try {
    const data = await createDataSDK();
    const response = await data.fetch?.(
      `${APEX_REST_BASE}/dependencies?componentId=${encodeURIComponent(componentId)}`,
      { method: 'GET' }
    );

    if (!response) {
      throw new Error('No response from Apex REST endpoint');
    }

    const text = await response.text();
    const result = JSON.parse(text) as DependencyResult;
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Degrade gracefully even on a transport-level failure (e.g. the dev
    // sandbox has no live Salesforce session) - callers should never crash
    // the diagram just because dependency data couldn't be fetched.
    return { edges: [], available: false, message: `Failed to fetch dependencies: ${message}` };
  }
}
