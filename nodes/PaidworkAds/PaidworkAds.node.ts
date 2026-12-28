import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { apiRequest, getCampaigns } from '../transport';

async function sendConversion(this: IExecuteFunctions, itemIndex: number): Promise<IDataObject> {
	const clean = (value: unknown) => String(value ?? '').trim();
	const extra = this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject;
	const body: IDataObject = {
		click_id: clean(this.getNodeParameter('clickId', itemIndex, '')),
		event: clean(this.getNodeParameter('event', itemIndex, '')),
		event_id: clean(this.getNodeParameter('eventId', itemIndex, '')),
	};
	if (!body.click_id) {
		// Most contacts in a CRM did not come from Paidwork Ads. That is not an error.
		return { status: 'skipped', message: 'No click ID: this contact did not come from Paidwork Ads.' };
	}
	const value = clean(extra.value);
	if (value) {
		if (!/^\d{1,9}(\.\d{1,4})?$/.test(value)) {
			throw new NodeOperationError(this.getNode(), 'Value must be a plain number, for example 49.99', { itemIndex });
		}
		body.value = value;
		body.currency = clean(extra.currency).toUpperCase() || 'USD';
	}
	// The credential sets the address and signs the body.
	const response = await this.helpers.httpRequestWithAuthentication.call(this, 'paidworkAdsTrackingApi', {
		method: 'POST',
		url: 'https://ads.paidwork.com/postback',
		body,
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	});
	const data = (response.body ?? {}) as IDataObject;
	if (response.statusCode >= 400 && data.status !== 'unknown_click') {
		throw new NodeApiError(this.getNode(), data as JsonObject, {
			itemIndex,
			httpCode: String(response.statusCode),
			message: clean(data.message) || 'Paidwork Ads did not accept the conversion',
		});
	}
	return { event_id: body.event_id, status: data.status, message: data.message };
}

export class PaidworkAds implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Paidwork Ads',
		name: 'paidworkAds',
		icon: { light: 'file:../../icons/paidwork.svg', dark: 'file:../../icons/paidwork.dark.svg' },
		group: ['output'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Ask real people, manage campaigns and send conversions to Paidwork Ads',
		defaults: { name: 'Paidwork Ads' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{ name: 'paidworkAdsApi', required: true, displayOptions: { show: { resource: ['campaign', 'question'] } } },
			{ name: 'paidworkAdsTrackingApi', required: true, displayOptions: { show: { resource: ['conversion'] } } },
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Campaign', value: 'campaign' },
					{ name: 'Conversion', value: 'conversion' },
					{ name: 'Question', value: 'question' },
				],
				default: 'campaign',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['campaign'] } },
				options: [
					{ name: 'Get', value: 'get', action: 'Get a campaign', description: 'Get the status, spend and results of a campaign' },
					{ name: 'Get Many', value: 'getAll', action: 'Get many campaigns', description: 'Get many campaigns, newest first' },
					{ name: 'Pause', value: 'pause', action: 'Pause a campaign', description: 'Stop new tasks from starting' },
					{ name: 'Resume', value: 'resume', action: 'Resume a campaign', description: 'Let people start tasks again' },
				],
				default: 'getAll',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['conversion'] } },
				options: [
					{
						name: 'Send',
						value: 'send',
						action: 'Send a conversion',
						description: 'Tell Paidwork Ads that a person from your campaign did something, for example became a customer',
					},
				],
				default: 'send',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['question'] } },
				options: [
					{
						name: 'Ask',
						value: 'ask',
						action: 'Ask people a question',
						description: 'Ask 1 to 20 people one question. Accepted answers are paid from your prepaid balance.',
					},
					{ name: 'Get Answer', value: 'get', action: 'Get the answer to a question', description: 'Get the votes and the consensus' },
				],
				default: 'ask',
			},
			{
				displayName: 'Campaign Name or ID',
				name: 'campaignId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getCampaigns' },
				required: true,
				default: '',
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
				displayOptions: { show: { resource: ['campaign'], operation: ['get', 'pause', 'resume'] } },
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: { show: { resource: ['campaign'], operation: ['getAll'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: { show: { resource: ['campaign'], operation: ['getAll'], returnAll: [false] } },
			},
			{
				displayName: 'Click ID',
				name: 'clickId',
				type: 'string',
				required: true,
				default: '',
				description:
					'The value of pw_click from the address of your landing page, saved with the contact. Contacts without it are skipped.',
				displayOptions: { show: { resource: ['conversion'] } },
			},
			{
				displayName: 'Event Name',
				name: 'event',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. purchase',
				description: 'Use the name your campaign pays for',
				displayOptions: { show: { resource: ['conversion'] } },
			},
			{
				displayName: 'Event ID',
				name: 'eventId',
				type: 'string',
				required: true,
				default: '',
				description:
					'An ID that never changes for this event, such as the deal or order ID. An event with the same ID is counted once.',
				displayOptions: { show: { resource: ['conversion'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['conversion'] } },
				options: [
					{
						displayName: 'Currency',
						name: 'currency',
						type: 'string',
						default: 'USD',
						description: 'Three letters. Used only with a value.',
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
						placeholder: 'e.g. 49.99',
						description: 'A plain number, for example 49.99',
					},
				],
			},
			{
				displayName: 'Question',
				name: 'question',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. Which reply is clearer?',
				description: 'What people should answer. Do not include personal data.',
				displayOptions: { show: { resource: ['question'], operation: ['ask'] } },
			},
			{
				displayName: 'Answers to Choose From',
				name: 'options',
				type: 'string',
				typeOptions: { multipleValues: true, multipleValueButtonText: 'Add Answer' },
				required: true,
				default: [],
				description: 'From 2 to 6 answers',
				displayOptions: { show: { resource: ['question'], operation: ['ask'] } },
			},
			{
				displayName: 'People',
				name: 'people',
				type: 'number',
				required: true,
				typeOptions: { minValue: 1, maxValue: 20 },
				default: 3,
				description: 'How many different people answer',
				displayOptions: { show: { resource: ['question'], operation: ['ask'] } },
			},
			{
				displayName: 'Price per Answer (USD)',
				name: 'reward',
				type: 'number',
				required: true,
				typeOptions: { minValue: 0.05, numberPrecision: 2 },
				default: 0.1,
				description: 'Paid from your prepaid balance for each accepted answer',
				displayOptions: { show: { resource: ['question'], operation: ['ask'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['question'], operation: ['ask'] } },
				options: [
					{
						displayName: 'Context',
						name: 'context',
						type: 'string',
						typeOptions: { rows: 3 },
						default: '',
						description: 'Text shown under the question. Do not include personal data.',
					},
					{
						displayName: 'Picture URL',
						name: 'imageUrl',
						type: 'string',
						default: '',
						placeholder: 'e.g. https://example.com/photo.jpg',
						description:
							'Picture shown above the question: a public address of a JPG, PNG, WebP or GIF up to 10 MB. It is copied and checked before people see it.',
					},
				],
			},
			{
				displayName: 'Question ID',
				name: 'questionId',
				type: 'string',
				required: true,
				default: '',
				description: 'The ID returned by the Ask operation',
				displayOptions: { show: { resource: ['question'], operation: ['get'] } },
			},
		],
	};

	methods = { loadOptions: { getCampaigns } };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const out: INodeExecutionData[] = [];
		const items = this.getInputData();

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				let results: IDataObject[] = [];

				if (resource === 'conversion') {
					results = [await sendConversion.call(this, i)];
				} else if (resource === 'question' && operation === 'ask') {
					const { context, imageUrl } = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
					const runIndex = this.getWorkflowDataProxy(i).$runIndex as number;
					const data = await apiRequest.call(this, 'POST', '/ask', {
						body: {
							question: this.getNodeParameter('question', i) as string,
							options: (this.getNodeParameter('options', i) as unknown as string[]).filter((o) => String(o).trim() !== ''),
							people: this.getNodeParameter('people', i) as number,
							reward_usd: (this.getNodeParameter('reward', i) as number).toFixed(2),
							...(context ? { context } : {}),
							...(imageUrl ? { image_url: String(imageUrl).trim() } : {}),
						},
						// Retry On Fail repeats the same request, so it does not create a second paid question.
						idempotencyKey: `n8n-${this.getExecutionId()}-${this.getNode().id}-${runIndex}-${i}`.slice(0, 80),
					});
					results = [(data.ask as IDataObject) ?? data];
				} else if (resource === 'question') {
					const id = encodeURIComponent(this.getNodeParameter('questionId', i) as string);
					const data = await apiRequest.call(this, 'GET', `/ask/${id}`);
					results = [(data.ask as IDataObject) ?? data];
				} else if (operation === 'getAll') {
					const wanted = (this.getNodeParameter('returnAll', i) as boolean)
						? Infinity
						: (this.getNodeParameter('limit', i) as number);
					let after = '';
					do {
						const qs: IDataObject = { limit: Math.min(100, wanted - results.length), ...(after ? { after } : {}) };
						const data = await apiRequest.call(this, 'GET', '/campaigns', { qs });
						results.push(...((data.campaigns as IDataObject[]) ?? []));
						after = (data.next_after as string) ?? '';
					} while (after && results.length < wanted);
				} else {
					const id = encodeURIComponent(this.getNodeParameter('campaignId', i) as string);
					const data =
						operation === 'get'
							? await apiRequest.call(this, 'GET', `/campaigns/${id}`)
							: await apiRequest.call(this, 'POST', `/campaigns/${id}/${operation}`);
					results = [(data.campaign as IDataObject) ?? data];
				}
				out.push(...results.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (!this.continueOnFail()) {
					throw error instanceof NodeOperationError
						? error
						: new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
				}
				out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}
		return [out];
	}
}
