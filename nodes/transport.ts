import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

const API = 'https://ads.paidwork.com/api/v1';

export async function apiRequest(
	this: IExecuteFunctions | ILoadOptionsFunctions | IPollFunctions,
	method: IHttpRequestMethods,
	path: string,
	options: { body?: IDataObject; qs?: IDataObject; idempotencyKey?: string } = {},
): Promise<IDataObject> {
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(this, 'paidworkAdsApi', {
			method,
			url: `${API}${path}`,
			qs: options.qs,
			body: options.body,
			headers: options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : undefined,
			json: true,
		})) as IDataObject;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

export async function getCampaigns(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const data = await apiRequest.call(this, 'GET', '/campaigns', { qs: { limit: 100 } });
	return ((data.campaigns as IDataObject[]) ?? []).map((campaign) => ({
		name: `${campaign.title as string} (${campaign.status as string})`,
		value: campaign.id as string,
	}));
}
