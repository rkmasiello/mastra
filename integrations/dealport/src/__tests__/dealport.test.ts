import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createDealportFindOwnerTool,
  createDealportGetRecordTool,
  createDealportPreviewCompaniesTool,
  createDealportSearchBuildingsTool,
  createDealportSearchCompaniesTool,
  createDealportTools,
} from '../index.js';

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  delete process.env.DP_API_KEY;
  delete process.env.DEALPORT_API_KEY;
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.restoreAllMocks();
});

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('@mastra/dealport', () => {
  it('throws when no API key is configured', async () => {
    const tool = createDealportPreviewCompaniesTool();
    await expect(tool.execute!({ state: 'OH' }, {} as any)).rejects.toThrow(/Dealport API key is required/);
  });

  it('posts preview_companies filters and uses explicit apiKey over env', async () => {
    process.env.DP_API_KEY = 'dp_env_key';
    const fetchMock = vi.fn(async () => jsonResponse({ matching_count: 84, sample_companies: [] }));
    const tool = createDealportPreviewCompaniesTool({ apiKey: 'dp_explicit', fetch: fetchMock });

    const out = await tool.execute!(
      { state: 'oh', naics: ['238220'], minEmployees: 15, independent: true },
      {} as any,
    );

    expect(out).toEqual({ matching_count: 84, sample_companies: [] });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://app.dealport.com/api/v1/companies/preview');
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer dp_explicit' });
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      state: 'OH',
      naics: ['238220'],
      min_employees: 15,
      independent: true,
    });
  });

  it('encodes search_companies and search_buildings query parameters', async () => {
    process.env.DEALPORT_API_KEY = 'dp_alt_env';
    const fetchMock = vi.fn(async () => jsonResponse({ items: [] }));
    const tools = createDealportTools({ fetch: fetchMock });

    await tools.dealportSearchCompanies.execute!(
      { state: 'tx', cities: ['Austin', 'Dallas'], independent: true, limit: 10 },
      {} as any,
    );
    expect(fetchMock.mock.calls[0]![0]).toBe(
      'https://app.dealport.com/api/v1/companies?state=TX&cities=Austin%2CDallas&limit=10&independent=1',
    );

    await tools.dealportSearchBuildings.execute!(
      { borough: 'mn', minUnits: 20, loanDueBy: 2027, limit: 5 },
      {} as any,
    );
    expect(fetchMock.mock.calls[1]![0]).toBe(
      'https://app.dealport.com/api/v1/buildings?borough=MN&min_units=20&loan_due_by=2027&limit=5',
    );
  });

  it('rejects invalid NYC boroughs and path traversal in recordId', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ id: '1008350041' }));
    const buildings = createDealportSearchBuildingsTool({ apiKey: 'dp_test', fetch: fetchMock });
    const record = createDealportGetRecordTool({ apiKey: 'dp_test', fetch: fetchMock });
    const owner = createDealportFindOwnerTool({ apiKey: 'dp_test', fetch: fetchMock });

    await expect(buildings.execute!({ borough: 'SF' }, {} as any)).rejects.toThrow(/MN, BK, QN, BX, or SI/);
    await expect(record.execute!({ recordId: '../balance' }, {} as any)).rejects.toThrow(/path segment/);

    await record.execute!({ recordId: '1008350041' }, {} as any);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://app.dealport.com/api/v1/records/1008350041');

    await owner.execute!(
      { companyId: '00000000-0000-0000-0000-000000000001', person: 'Alex Example' },
      {} as any,
    );
    expect(fetchMock.mock.calls[1]![0]).toBe('https://app.dealport.com/api/v1/owners');
  });
});
