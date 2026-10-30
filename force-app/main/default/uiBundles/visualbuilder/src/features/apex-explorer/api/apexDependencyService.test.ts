import { describe, expect, it, vi, beforeEach } from 'vitest';

const fetchMock = vi.fn();

vi.mock('@salesforce/sdk-data', () => ({
  createDataSDK: vi.fn(async () => ({ fetch: fetchMock })),
}));

import { getComponentDependencies } from './apexDependencyService';

describe('getComponentDependencies', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('returns edges and available:true on a successful response', async () => {
    fetchMock.mockResolvedValue({
      text: async () =>
        JSON.stringify({
          available: true,
          edges: [
            {
              sourceId: '1',
              sourceName: 'AccountTrigger',
              sourceType: 'ApexTrigger',
              targetId: '2',
              targetName: 'AccountHandler',
              targetType: 'ApexClass',
            },
          ],
        }),
    });

    const result = await getComponentDependencies('1');

    expect(result.available).toBe(true);
    expect(result.edges).toHaveLength(1);
    expect(result.edges[0].targetName).toBe('AccountHandler');
  });

  it('degrades gracefully (does not throw) when the REST proxy itself is unreachable', async () => {
    fetchMock.mockRejectedValue(new Error('network error'));

    const result = await getComponentDependencies('1');

    expect(result.available).toBe(false);
    expect(result.edges).toHaveLength(0);
    expect(result.message).toContain('network error');
  });

  it('degrades gracefully when the SDK has no fetch implementation at all', async () => {
    fetchMock.mockReset();
    // simulate createDataSDK() resolving to an object without a usable fetch
    const { createDataSDK } = await import('@salesforce/sdk-data');
    (createDataSDK as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({});

    const result = await getComponentDependencies('1');

    expect(result.available).toBe(false);
    expect(result.edges).toHaveLength(0);
  });

  it('passes the componentId through to the REST endpoint as a query param', async () => {
    fetchMock.mockResolvedValue({
      text: async () => JSON.stringify({ available: true, edges: [] }),
    });

    await getComponentDependencies('01p000000000XYZ');

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('componentId=01p000000000XYZ'),
      expect.objectContaining({ method: 'GET' })
    );
  });
});
