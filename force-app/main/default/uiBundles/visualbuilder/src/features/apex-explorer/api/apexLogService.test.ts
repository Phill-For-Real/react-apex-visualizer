import { describe, expect, it, vi, beforeEach } from 'vitest';

const fetchMock = vi.fn();

vi.mock('@salesforce/sdk-data', () => ({
  createDataSDK: vi.fn(async () => ({ fetch: fetchMock })),
}));

import { listApexLogs, getApexLogBody } from './apexLogService';

describe('listApexLogs', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('returns logs and available:true on a successful response', async () => {
    fetchMock.mockResolvedValue({
      text: async () =>
        JSON.stringify({
          available: true,
          logs: [
            {
              id: '07L000000000001',
              operation: 'MyTrigger',
              status: 'Success',
              logUserId: '005000000000001',
              logLength: 2048,
              startTime: '2026-10-31T12:00:00.000Z',
              durationMilliseconds: 123,
            },
          ],
        }),
    });

    const result = await listApexLogs();

    expect(result.available).toBe(true);
    expect(result.logs).toHaveLength(1);
    expect(result.logs[0].operation).toBe('MyTrigger');
  });

  it('degrades gracefully (does not throw) when the REST proxy itself is unreachable', async () => {
    fetchMock.mockRejectedValue(new Error('network error'));

    const result = await listApexLogs();

    expect(result.available).toBe(false);
    expect(result.logs).toHaveLength(0);
    expect(result.message).toContain('network error');
  });

  it('degrades gracefully when the SDK has no fetch implementation at all', async () => {
    fetchMock.mockReset();
    const { createDataSDK } = await import('@salesforce/sdk-data');
    (createDataSDK as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({});

    const result = await listApexLogs();

    expect(result.available).toBe(false);
    expect(result.logs).toHaveLength(0);
  });

  it('requests the /logs endpoint', async () => {
    fetchMock.mockResolvedValue({
      text: async () => JSON.stringify({ available: true, logs: [] }),
    });

    await listApexLogs();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/apex-log-reader/logs'),
      expect.objectContaining({ method: 'GET' })
    );
  });
});

describe('getApexLogBody', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('returns the raw body text and available:true on success', async () => {
    fetchMock.mockResolvedValue({
      text: async () =>
        JSON.stringify({
          id: '07L000000000001',
          available: true,
          body: '09:33:12.1 (0)|SOQL_EXECUTE_BEGIN|[5]|Aggregations:0|SELECT Id FROM Account',
        }),
    });

    const result = await getApexLogBody('07L000000000001');

    expect(result.available).toBe(true);
    expect(result.body).toContain('SOQL_EXECUTE_BEGIN');
  });

  it('degrades gracefully when the body fetch fails', async () => {
    fetchMock.mockRejectedValue(new Error('404'));

    const result = await getApexLogBody('missing-id');

    expect(result.available).toBe(false);
    expect(result.body).toBeNull();
    expect(result.message).toContain('404');
  });

  it('encodes the log ID into the request path', async () => {
    fetchMock.mockResolvedValue({
      text: async () => JSON.stringify({ id: '07L/weird', available: true, body: '' }),
    });

    await getApexLogBody('07L/weird');

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/apex-log-reader/logs/07L%2Fweird/body'),
      expect.objectContaining({ method: 'GET' })
    );
  });
});
