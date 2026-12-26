import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class PaidworkAdsApi implements ICredentialType {
	name = 'paidworkAdsApi';

	displayName = 'Paidwork Ads API';

	icon: Icon = { light: 'file:../icons/paidwork.svg', dark: 'file:../icons/paidwork.dark.svg' };

	documentationUrl = 'https://github.com/Paidwork-com/n8n-nodes-paidwork-ads?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description: 'Create it in Paidwork Ads: Settings > API keys',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://ads.paidwork.com/api/v1',
			url: '/me',
		},
	};
}
