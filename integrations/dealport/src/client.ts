export const DEFAULT_BASE_URL = 'https://app.dealport.com';

export type DealportClientOptions = {
  /**
   * Dealport workspace API key (dp_live_...). Falls back to `DP_API_KEY`
   * then `DEALPORT_API_KEY` environment variables when not provided.
   */
  apiKey?: string;
  /**
   * Override the Dealport API base URL. Defaults to `https://app.dealport.com`.
   */
  baseUrl?: string;
  /**
   * Optional `fetch` implementation for tests, retries, or instrumentation.
   */
  fetch?: typeof fetch;
};

export type DealportCompanyFilters = {
  q?: string;
  state?: string;
  cities?: string[];
  counties?: string[];
  naics?: string[];
  domain?: string;
  minRevenue?: number;
  maxRevenue?: number;
  minEmployees?: number;
  maxEmployees?: number;
  independent?: boolean;
  licensed?: boolean;
  ownerContact?: boolean;
  limit?: number;
  cursor?: string;
};

const VALID_NYC_BOROUGHS = new Set(['MN', 'BK', 'QN', 'BX', 'SI']);

function resolveApiKey(explicit?: string): string {
  const key = (explicit ?? process.env.DP_API_KEY ?? process.env.DEALPORT_API_KEY ?? '').trim();
  if (!key) {
    throw new Error(
      'Dealport API key is required. Pass { apiKey } or set the DP_API_KEY (or DEALPORT_API_KEY) environment variable.',
    );
  }
  return key;
}

export function normalizeCompanyFilters(input: DealportCompanyFilters): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (input.q?.trim()) out.q = input.q.trim();
  if (input.state?.trim()) out.state = input.state.trim().toUpperCase();
  if (input.domain?.trim()) out.domain = input.domain.trim();
  for (const key of ['cities', 'counties', 'naics'] as const) {
    const cleaned = input[key]?.map(item => item.trim()).filter(Boolean);
    if (cleaned && cleaned.length > 0) out[key] = cleaned;
  }
  if (typeof input.minRevenue === 'number') out.min_revenue = input.minRevenue;
  if (typeof input.maxRevenue === 'number') out.max_revenue = input.maxRevenue;
  if (typeof input.minEmployees === 'number') out.min_employees = input.minEmployees;
  if (typeof input.maxEmployees === 'number') out.max_employees = input.maxEmployees;
  if (typeof input.limit === 'number') out.limit = input.limit;
  if (input.cursor?.trim()) out.cursor = input.cursor.trim();
  if (input.independent === true) out.independent = true;
  if (input.licensed === true) out.licensed = true;
  if (input.ownerContact === true) out.owner_contact = true;
  return out;
}

export function encodeQueryString(filters: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(filters)) {
    if (val === true) {
      params.set(key, '1');
    } else if (Array.isArray(val)) {
      if (val.length > 0) params.set(key, val.join(','));
    } else if (val !== undefined && val !== null) {
      params.set(key, String(val));
    }
  }
  return params.toString();
}

export function sanitizeRecordSegment(recordId: string): string {
  const cleaned = recordId.trim();
  if (!cleaned || cleaned.includes('/') || cleaned.includes('\\') || cleaned.includes('..')) {
    throw new Error('recordId must be a single company UUID or 10-digit NYC BBL path segment.');
  }
  return encodeURIComponent(cleaned);
}

export function validateNycBorough(borough: string): string {
  const normalized = borough.trim().toUpperCase();
  if (!VALID_NYC_BOROUGHS.has(normalized)) {
    throw new Error('borough must be one of MN, BK, QN, BX, or SI.');
  }
  return normalized;
}

export async function dealportRequest<T = Record<string, unknown>>(
  path: string,
  init: { method?: 'GET' | 'POST'; body?: Record<string, unknown> } = {},
  options?: DealportClientOptions,
): Promise<T> {
  const apiKey = resolveApiKey(options?.apiKey);
  const baseUrl = (options?.baseUrl ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const fetchImpl = options?.fetch ?? fetch;
  const method = init.method ?? 'GET';

  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (init.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetchImpl(`${baseUrl}${path}`, {
    method,
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

  if (!response.ok) {
    const rawText = await response.text().catch(() => '');
    const text = rawText.length > 1000 ? `${rawText.slice(0, 1000)}...` : rawText;
    throw new Error(
      `Dealport API request failed with status ${response.status}${text ? `: ${text}` : ''}`,
    );
  }

  return (await response.json()) as T;
}
