# @mastra/dealport

[Dealport](https://dealport.com) tools for [Mastra](https://mastra.ai) agents covering 28M+ cited US private company Records, NYC commercial and multifamily building Records, free (`$0.00`) market sizing, and verified human owner contacts.

## Installation

```bash
npm install @mastra/dealport
```

## Usage

Set `DP_API_KEY` (from [app.dealport.com/connect?tab=keys](https://app.dealport.com/connect?tab=keys); new accounts start with a `$5.00` free USD balance).

```typescript
import { Agent } from '@mastra/core/agent';
import { createDealportTools } from '@mastra/dealport';

export const originationAgent = new Agent({
  id: 'origination-agent',
  name: 'Origination Agent',
  model: 'openai/gpt-5.6-sol',
  instructions:
    'Size US private company markets with dealportPreviewCompanies ($0.00) before pulling paid company or building Records.',
  tools: createDealportTools(),
});
```

## Remote Streamable HTTP MCP Alternative (`@mastra/mcp`)

Mastra agents can also connect directly to Dealport's Streamable HTTP MCP server (`https://app.dealport.com/api/mcp`) for the full 30-tool surface (including `Projects`, `Playbooks`, 50-state `lookup_property`, `match_company_list`, and outreach by **Avery**, Dealport's AI outreach specialist):

```typescript
import { MCPClient } from '@mastra/mcp';

export const dealportMcp = new MCPClient({
  servers: {
    dealport: {
      url: new URL('https://app.dealport.com/api/mcp'),
      requestInit: {
        headers: {
          Authorization: `Bearer ${process.env.DP_API_KEY}`,
        },
      },
    },
  },
});
```
