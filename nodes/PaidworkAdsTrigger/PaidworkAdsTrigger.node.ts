import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { apiRequest, getCampaigns } from '../transport';

const MAX_PAGES = 10;

export class PaidworkAdsTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Paidwork Ads Trigger',
		name: 'paidworkAdsTrigger',
		icon: { light: 'file:../../icons/paidwork.svg', dark: 'file:../../icons/paidwork.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts when work is accepted or rejected, or a campaign is reviewed in Paidwork Ads',
		defaults: { name: 'Paidwork Ads Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'paidworkAdsApi', required: true }],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: [
					{ name: 'Answer Accepted', value: 'answer.accepted' },
					{ name: 'Answer Rejected', value: 'answer.rejected' },
					{ name: 'Campaign Approved', value: 'campaign.approved' },
					{ name: 'Campaign Needs Changes', value: 'campaign.changes_requested' },
					{ name: 'Completed Action Accepted', value: 'completion.accepted' },
					{ name: 'Completed Action Rejected', value: 'completion.rejected' },
					{ name: 'Dispute Denied', value: 'dispute.denied' },
					{ name: 'Dispute Upheld', value: 'dispute.upheld' },
				],
				default: ['completion.accepted'],
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				options: [
					{
						displayName: 'Campaign Name or ID',
						name: 'campaignId',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getCampaigns' },
						default: '',
						description:
							'Only this campaign. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
				],
			},
		],
	};

	methods = { loadOptions: { getCampaigns } };

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const state = this.getWorkflowStaticData('node');
		const manual = this.getMode() === 'manual';
		const { campaignId } = this.getNodeParameter('additionalFields', {}) as IDataObject;
		const qs: IDataObject = {
			types: (this.getNodeParameter('events') as string[]).join(','),
			...(campaignId ? { campaign_id: campaignId } : {}),
		};

		if (manual) {
			const data = await apiRequest.call(this, 'GET', '/events', { qs: { ...qs, limit: 5 } });
			const events = (data.events as IDataObject[]) ?? [];
			return events.length ? [this.helpers.returnJsonArray(events)] : null;
		}

		// The first run only remembers where the feed is, so old events do not start the workflow.
		const first = state.started !== true;
		const events: IDataObject[] = [];
		let after = (state.after as string) ?? '';
		for (let page = 0; page < MAX_PAGES; page++) {
			const data = await apiRequest.call(this, 'GET', '/events', { qs: { ...qs, limit: 200, ...(after ? { after } : {}) } });
			events.push(...((data.events as IDataObject[]) ?? []));
			after = (data.next_after as string) || after;
			if (data.has_more !== true) {
				break;
			}
		}
		state.started = true;
		state.after = after;
		return first || events.length === 0 ? null : [this.helpers.returnJsonArray(events)];
	}
}
