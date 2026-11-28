import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

import {
  dealportRequest,
  encodeQueryString,
  normalizeCompanyFilters,
  sanitizeRecordSegment,
  validateNycBorough,
} from './client.js';
import type { DealportClientOptions } from './client.js';

const companyFilterFields = {
  q: z.string().optional().describe('Company name prefix (at least 2 characters).'),
  state: z.string().optional().describe('Two-letter US state code, e.g. OH.'),
  cities: z.array(z.string()).optional().describe('Cities within state.'),
  counties: z.array(z.string()).optional().describe('Counties within state.'),
  naics: z.array(z.string()).optional().describe('2-to-6 digit NAICS industry codes, e.g. ["238220"].'),
  domain: z.string().optional().describe('Company website domain, e.g. example.com.'),
  minRevenue: z.number().nonnegative().optional().describe('Minimum annual revenue in USD.'),
  maxRevenue: z.number().nonnegative().optional().describe('Maximum annual revenue in USD.'),
  minEmployees: z.number().int().nonnegative().optional().describe('Minimum headcount.'),
  maxEmployees: z.number().int().nonnegative().optional().describe('Maximum headcount.'),
  independent: z.boolean().optional().describe('Only privately held independent companies.'),
  licensed: z.boolean().optional().describe('Only companies holding an active state license.'),
  ownerContact: z.boolean().optional().describe('Only companies with owner phone or email on file.'),
};

export function createDealportPreviewCompaniesTool(config?: DealportClientOptions) {
  return createTool({
    id: 'dealport-preview-companies',
    description:
      'Size a US private company buy-box on Dealport for $0.00 before spending balance. Returns matching_count and up to 5 sample companies.',
    inputSchema: z.object(companyFilterFields),
    outputSchema: z.record(z.string(), z.unknown()),
    execute: async input => {
      const filters = normalizeCompanyFilters(input);
      delete filters.cursor;
      delete filters.limit;
      return dealportRequest('/api/v1/companies/preview', { method: 'POST', body: filters }, config);
    },
  });
}

export function createDealportSearchCompaniesTool(config?: DealportClientOptions) {
  return createTool({
    id: 'dealport-search-companies',
    description:
      'Search Dealport 28M+ cited US private company Records across geography, NAICS, revenue, headcount, and regulatory filters ($0.01/company; $0.00 repeat within 30 days).',
    inputSchema: z.object({
      ...companyFilterFields,
      limit: z.number().int().min(1).max(50).optional().describe('Maximum company Records to return (1-50).'),
      cursor: z.string().optional().describe('Pagination cursor from a previous response.'),
    }),
    outputSchema: z.record(z.string(), z.unknown()),
    execute: async input => {
      const qs = encodeQueryString(normalizeCompanyFilters(input));
      return dealportRequest(`/api/v1/companies${qs ? `?${qs}` : ''}`, { method: 'GET' }, config);
    },
  });
}

export function createDealportSearchBuildingsTool(config?: DealportClientOptions) {
  return createTool({
    id: 'dealport-search-buildings',
    description:
      'Search NYC commercial and multifamily building Records by borough (MN, BK, QN, BX, SI), unit count, and ACRIS mortgage maturity ($0.01/building; $0.00 repeat within 30 days).',
    inputSchema: z.object({
      borough: z.string().describe('NYC borough code: MN, BK, QN, BX, or SI.'),
      minUnits: z.number().int().min(1).optional().describe('Minimum unit count.'),
      q: z.string().optional().describe('Building address or owner name filter.'),
      loanDueBy: z.number().int().optional().describe('Maximum ACRIS mortgage maturity year.'),
      loanHolder: z.string().optional().describe('Mortgage holder category or lender filter.'),
      signal: z.string().optional().describe('Optional building signal filter.'),
      limit: z.number().int().min(1).max(50).optional().describe('Maximum building Records to return (1-50).'),
      cursor: z.string().optional().describe('Pagination cursor from a previous response.'),
    }),
    outputSchema: z.record(z.string(), z.unknown()),
    execute: async input => {
      const borough = validateNycBorough(input.borough);
      const qs = encodeQueryString({
        borough,
        min_units: input.minUnits,
        q: input.q?.trim() || undefined,
        loan_due_by: input.loanDueBy,
        loan_holder: input.loanHolder?.trim() || undefined,
        signal: input.signal?.trim() || undefined,
        limit: input.limit,
        cursor: input.cursor?.trim() || undefined,
      });
      return dealportRequest(`/api/v1/buildings?${qs}`, { method: 'GET' }, config);
    },
  });
}

export function createDealportGetRecordTool(config?: DealportClientOptions) {
  return createTool({
    id: 'dealport-get-record',
    description:
      'Open a cited Dealport company Record (UUID) or NYC building Record (10-digit BBL) with primary public-filing facts and principals ($0.01; $0.00 repeat within 30 days).',
    inputSchema: z.object({
      recordId: z.string().describe('Dealport company UUID or 10-digit NYC BBL.'),
    }),
    outputSchema: z.record(z.string(), z.unknown()),
    execute: async input => {
      const segment = sanitizeRecordSegment(input.recordId);
      return dealportRequest(`/api/v1/records/${segment}`, { method: 'GET' }, config);
    },
  });
}

export function createDealportFindOwnerTool(config?: DealportClientOptions) {
  return createTool({
    id: 'dealport-find-owner',
    description:
      'Resolve the verified human owner behind a Dealport company UUID with direct phones and emails ($0.09 hit; $0.00 miss or 30-day repeat).',
    inputSchema: z.object({
      companyId: z.string().describe('Dealport company UUID.'),
      person: z.string().optional().describe('Optional full name of a specific principal.'),
    }),
    outputSchema: z.record(z.string(), z.unknown()),
    execute: async input => {
      const companyId = input.companyId.trim();
      if (!companyId) {
        throw new Error('companyId is required.');
      }
      const body: Record<string, unknown> = { company_id: companyId };
      if (input.person?.trim()) body.person = input.person.trim();
      return dealportRequest('/api/v1/owners', { method: 'POST', body }, config);
    },
  });
}

export function createDealportTools(config?: DealportClientOptions) {
  return {
    dealportPreviewCompanies: createDealportPreviewCompaniesTool(config),
    dealportSearchCompanies: createDealportSearchCompaniesTool(config),
    dealportSearchBuildings: createDealportSearchBuildingsTool(config),
    dealportGetRecord: createDealportGetRecordTool(config),
    dealportFindOwner: createDealportFindOwnerTool(config),
  };
}
