/**
 * Client-side service for fetching Apex classes and triggers from the org.
 * Uses the Apex REST proxy (ApexSourceBrowserController) to access Tooling API data.
 */
import { createDataSDK } from '@salesforce/sdk-data';

export interface ApexSourceItem {
  id: string;
  name: string;
  type: 'Class' | 'Trigger';
}

export interface ApexSourceRecord extends ApexSourceItem {
  body: string;
  /**
   * True when `body` is Salesforce's "(hidden)" placeholder for a
   * managed-package/certified component whose real source the running
   * user isn't entitled to see - not valid Apex, must never be fed into
   * the parser.
   */
  isHidden: boolean;
}

const APEX_REST_BASE = '/services/apexrest/apex-source-browser';

/**
 * Fetch list of all Apex classes in the org (for search/browse).
 * Returns name and ID only for efficiency.
 */
export async function listApexClasses(): Promise<ApexSourceItem[]> {
  try {
    const data = await createDataSDK();
    const response = await data.fetch?.(`${APEX_REST_BASE}/classes`, {
      method: 'GET',
    });

    if (!response) {
      throw new Error('No response from Apex REST endpoint');
    }

    const text = await response.text();

    if (!response.ok) {
      throw new Error(`Apex REST endpoint returned HTTP ${response.status}: ${text.slice(0, 200)}`);
    }

    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      throw new Error(`Expected an array of classes, got: ${text.slice(0, 200)}`);
    }
    return parsed as ApexSourceItem[];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to list Apex classes: ${message}`);
  }
}

/**
 * Fetch list of all Apex triggers in the org (for search/browse).
 * Returns name and ID only for efficiency.
 */
export async function listApexTriggers(): Promise<ApexSourceItem[]> {
  try {
    const data = await createDataSDK();
    const response = await data.fetch?.(`${APEX_REST_BASE}/triggers`, {
      method: 'GET',
    });

    if (!response) {
      throw new Error('No response from Apex REST endpoint');
    }

    const text = await response.text();

    if (!response.ok) {
      throw new Error(`Apex REST endpoint returned HTTP ${response.status}: ${text.slice(0, 200)}`);
    }

    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      throw new Error(`Expected an array of triggers, got: ${text.slice(0, 200)}`);
    }
    return parsed as ApexSourceItem[];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to list Apex triggers: ${message}`);
  }
}

/**
 * Fetch a single Apex class with its source code (Body).
 */
export async function getApexClass(classId: string): Promise<ApexSourceRecord> {
  try {
    const data = await createDataSDK();
    const response = await data.fetch?.(`${APEX_REST_BASE}/classes/${classId}`, {
      method: 'GET',
    });

    if (!response) {
      throw new Error('No response from Apex REST endpoint');
    }

    const text = await response.text();

    if (!response.ok) {
      throw new Error(`Apex REST endpoint returned HTTP ${response.status}: ${text.slice(0, 200)}`);
    }

    return JSON.parse(text) as ApexSourceRecord;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to fetch Apex class: ${message}`);
  }
}

/**
 * Fetch a single Apex trigger with its source code (Body).
 */
export async function getApexTrigger(triggerId: string): Promise<ApexSourceRecord> {
  try {
    const data = await createDataSDK();
    const response = await data.fetch?.(`${APEX_REST_BASE}/triggers/${triggerId}`, {
      method: 'GET',
    });

    if (!response) {
      throw new Error('No response from Apex REST endpoint');
    }

    const text = await response.text();

    if (!response.ok) {
      throw new Error(`Apex REST endpoint returned HTTP ${response.status}: ${text.slice(0, 200)}`);
    }

    return JSON.parse(text) as ApexSourceRecord;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to fetch Apex trigger: ${message}`);
  }
}

/**
 * Search/filter a list of items by name (case-insensitive substring match).
 */
export function searchByName(
  items: ApexSourceItem[],
  searchTerm: string
): ApexSourceItem[] {
  if (!searchTerm.trim()) {
    return items;
  }

  const lowerSearch = searchTerm.toLowerCase();
  return items.filter((item) => item.name.toLowerCase().includes(lowerSearch));
}
