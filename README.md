# n8n-nodes-paidwork-ads

n8n community nodes for [Paidwork Ads](https://ads.paidwork.com): real people visit your site, sign up, install your
app or answer a question, and you pay only for accepted work.

[Installation](#installation) · [Operations](#operations) · [Credentials](#credentials) · [CRM example](#send-crm-deals-as-conversions) · [Resources](#resources)

## Installation

In n8n open **Settings > Community nodes > Install** and enter `n8n-nodes-paidwork-ads`.
More in the [n8n guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Operations

**Paidwork Ads**

| Resource | Operations |
|---|---|
| Campaign | Get, Get Many, Pause, Resume |
| Conversion | Send: tell Paidwork Ads that a person from your campaign did something, for example became a customer |
| Question | Ask 1 to 20 people one question, with a picture if you like, Get Answer (votes and consensus) |

**Asking a question costs money.** Accepted answers are paid from your prepaid balance, at the price you set. People
need minutes to hours, so read the answer later: with a Wait node, or in another workflow. The node can be used as a tool by an AI agent;
set spending limits on the API key first.

**Paidwork Ads Trigger** starts a workflow when a completed action or an answer is accepted or rejected, when a
campaign is approved or needs changes, and when a dispute is decided. It polls the event feed and starts with events
that happen after you activate the workflow. Test keys have no event feed, so use a live key for the trigger.

## Credentials

**Paidwork Ads API** (campaigns, questions, trigger): create a key in Paidwork Ads under Settings > API keys, with the
scopes `campaigns:read`, `campaigns:write` and `balance:read`. A key that starts with `pwk_test_` works in a sandbox: nothing is
shown to people and nothing is charged.

**Paidwork Ads Conversion Tracking API** (conversions): copy the postback address and the signing secret from
[Conversion tracking](https://ads.paidwork.com/conversion-tracking).

## Send CRM deals as conversions

Works with HubSpot, Salesforce, Pipedrive and any other CRM that n8n can read.

1. Paidwork Ads adds `pw_click` to the address of your landing page. Save it with the contact: add a hidden field to
   your form and a text field for it in the CRM.
2. Start the workflow when a deal is won.
3. Add **Paidwork Ads > Conversion > Send**. Click ID = the saved field, Event ID = the deal ID, Event Name = for
   example `purchase`.

Contacts without a click ID are skipped, so you can send every deal. A campaign that pays for an event has a time
limit after the click (24 hours by default, at most 7 days). Later events are counted but not paid.

## Compatibility

Built with `@n8n/node-cli` 1.7. No runtime dependencies.

## Resources

- [Paidwork Ads API](https://ads.paidwork.com/developers)
- [MCP server for AI agents](https://github.com/Paidwork-com/paidwork-ads-mcp)
- Support: <ads@paidwork.com>

## License

[MIT](LICENSE)
