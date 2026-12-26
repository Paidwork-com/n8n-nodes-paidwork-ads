import { createHmac } from 'crypto';
import type {
	ICredentialDataDecryptedObject,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	IDataObject,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';

const POSTBACK = /^https:\/\/ads\.paidwork\.com\/postback\/[a-f0-9]{20}$/;

/** Conversions are signed, not sent with an API key: sig = HMAC-SHA256(secret, "click_id|event|event_id[|value|currency]"). */
export class PaidworkAdsTrackingApi implements ICredentialType {
	name = 'paidworkAdsTrackingApi';

	displayName = 'Paidwork Ads Conversion Tracking API';

	icon: Icon = { light: 'file:../icons/paidwork.svg', dark: 'file:../icons/paidwork.dark.svg' };

	documentationUrl = 'https://github.com/Paidwork-com/n8n-nodes-paidwork-ads?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Postback Address',
			name: 'trackingUrl',
			type: 'string',
			required: true,
			default: '',
			placeholder: 'https://ads.paidwork.com/postback/...',
			description: 'Copy it from the Conversion tracking page in Paidwork Ads',
		},
		{
			displayName: 'Signing Secret',
			name: 'trackingSecret',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description: 'It is on the same page as the postback address',
		},
	];

	async authenticate(
		credentials: ICredentialDataDecryptedObject,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const url = String(credentials.trackingUrl ?? '').trim();
		if (!POSTBACK.test(url)) {
			throw new Error('Copy the postback address exactly as Paidwork Ads shows it: https://ads.paidwork.com/postback/...');
		}
		const body = { ...(requestOptions.body as IDataObject) };
		const signed = [body.click_id, body.event, body.event_id];
		if (body.value) {
			signed.push(body.value, body.currency);
		}
		body.sig = createHmac('sha256', String(credentials.trackingSecret ?? '').trim())
			.update(signed.join('|'))
			.digest('hex');
		return { ...requestOptions, baseURL: undefined, url, body };
	}

	test: ICredentialTestRequest = {
		request: {
			method: 'POST',
			url: '={{$credentials.trackingUrl}}',
			body: { click_id: 'test', event: 'connection_test', event_id: 'n8n' },
			json: true,
		},
	};
}
