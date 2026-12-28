'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { PaidworkAds } = require('../dist/nodes/PaidworkAds/PaidworkAds.node.js');
const { PaidworkAdsTrigger } = require('../dist/nodes/PaidworkAdsTrigger/PaidworkAdsTrigger.node.js');
const { PaidworkAdsTrackingApi } = require('../dist/credentials/PaidworkAdsTrackingApi.credentials.js');

const context = (params, reply, extra = {}) => {
	const calls = [];
	const state = {};
	return {
		calls,
		state,
		getInputData: () => extra.items ?? [{ json: {} }],
		getNodeParameter: (name, a, b) => (name in params ? params[name] : typeof a === 'number' ? b : a),
		getNode: () => ({ id: 'node-1', name: 'Paidwork Ads', type: 'x', typeVersion: 1, position: [0, 0], parameters: {} }),
		getExecutionId: () => '77',
		getWorkflowDataProxy: () => ({ $runIndex: 0 }),
		getWorkflowStaticData: () => state,
		getMode: () => extra.mode ?? 'trigger',
		continueOnFail: () => extra.continueOnFail ?? false,
		helpers: {
			returnJsonArray: (a) => a.map((json) => ({ json })),
			httpRequestWithAuthentication: async function (credential, options) {
				calls.push({ credential, ...options });
				const r = reply(options, calls.length);
				if (r instanceof Error) throw r;
				return r;
			},
		},
	};
};
const run = (c) => new PaidworkAds().execute.call(c);

test('conversion: skipped without a click, unknown click is an answer, a refused signature is an error', async () => {
	const base = { resource: 'conversion', operation: 'send', event: 'purchase', eventId: 'd1' };
	let c = context({ ...base, clickId: '' }, () => assert.fail('no request expected'));
	assert.equal((await run(c))[0][0].json.status, 'skipped');
	c = context({ ...base, clickId: 'abc', additionalFields: { value: 49.99, currency: 'eur' } }, () => ({ statusCode: 200, body: { status: 'confirmed', message: 'ok' } }));
	assert.equal((await run(c))[0][0].json.status, 'confirmed');
	assert.equal(c.calls[0].credential, 'paidworkAdsTrackingApi');
	assert.deepEqual(c.calls[0].body, { click_id: 'abc', event: 'purchase', event_id: 'd1', value: '49.99', currency: 'EUR' });
	c = context({ ...base, clickId: 'abc' }, () => ({ statusCode: 404, body: { status: 'unknown_click', message: 'x' } }));
	assert.equal((await run(c))[0][0].json.status, 'unknown_click');
	c = context({ ...base, clickId: 'abc' }, () => ({ statusCode: 403, body: { status: 'refused_signature', message: 'The signature is wrong.' } }));
	await assert.rejects(run(c), /signature is wrong/);
	c = context({ ...base, clickId: 'abc', additionalFields: { value: '1,299' } }, () => assert.fail('no request expected'));
	await assert.rejects(run(c), /plain number/);
});

test('tracking credential signs like the Paidwork Ads server and refuses other addresses', async () => {
	const credentials = { trackingUrl: 'https://ads.paidwork.com/postback/0123456789abcdef0123', trackingSecret: 's' };
	const api = new PaidworkAdsTrackingApi();
	const out = await api.authenticate(credentials, { url: 'x', body: { click_id: 'c', event: 'e', event_id: 'i', value: '5', currency: 'USD' } });
	assert.equal(out.url, credentials.trackingUrl);
	assert.equal(out.body.sig, createHmac('sha256', 's').update('c|e|i|5|USD').digest('hex'));
	await assert.rejects(api.authenticate({ ...credentials, trackingUrl: 'https://evil.example/' }, { url: 'x', body: {} }), /postback address/);
});

test('question: a retry carries the same key, empty answers are dropped', async () => {
	const p = { resource: 'question', operation: 'ask', question: 'Which one?', options: ['A', 'B', ' '], people: 3, reward: 0.1, additionalFields: {} };
	const c = context(p, () => ({ ask: { id: 'q1', status: 'in_review' } }));
	assert.equal((await run(c))[0][0].json.id, 'q1');
	await run(c);
	assert.deepEqual(c.calls[0].body, { question: 'Which one?', options: ['A', 'B'], people: 3, reward_usd: '0.10' });
	assert.match(c.calls[0].headers['Idempotency-Key'], /^[A-Za-z0-9_\-:.]{1,80}$/);
	const d = context({ ...p, additionalFields: { context: 'x', imageUrl: ' https://example.com/a.jpg ' } }, () => ({ ask: { id: 'q2' } }));
	await run(d);
	assert.equal(d.calls[0].body.image_url, 'https://example.com/a.jpg');
	assert.equal(d.calls[0].body.context, 'x');
	assert.equal(c.calls[0].headers['Idempotency-Key'], c.calls[1].headers['Idempotency-Key']);
});

test('campaigns: pages up to the limit, pause, continue on fail', async () => {
	const c = context({ resource: 'campaign', operation: 'getAll', returnAll: false, limit: 150 }, (o, n) => ({ campaigns: Array.from({ length: o.qs.limit }, (_, i) => ({ id: `${n}-${i}` })), next_after: 'next' }));
	assert.equal((await run(c))[0].length, 150);
	assert.deepEqual(c.calls.map((x) => x.qs), [{ limit: 100 }, { limit: 50, after: 'next' }]);
	const d = context({ resource: 'campaign', operation: 'pause', campaignId: 'c1' }, () => ({ campaign: { id: 'c1', status: 'paused' } }));
	assert.equal((await run(d))[0][0].json.status, 'paused');
	assert.ok(d.calls[0].url.endsWith('/campaigns/c1/pause'));
	const f = context({ resource: 'campaign', operation: 'get', campaignId: 'c1' }, () => new Error('down'), { continueOnFail: true });
	assert.ok((await run(f))[0][0].json.error);
});

test('trigger: old events do not start it, new ones do, also when the feed was empty at first', async () => {
	const poll = (c) => new PaidworkAdsTrigger().poll.call(c);
	const c = context({ events: ['completion.accepted'] }, (o, n) =>
		n === 1 ? { events: [{ id: 'old' }], next_after: 'k1', has_more: false }
		: n === 2 ? { events: [{ id: 'a' }], next_after: 'k2', has_more: true }
		: { events: [{ id: 'b' }], next_after: 'k3', has_more: false });
	assert.equal(await poll(c), null);
	assert.deepEqual((await poll(c))[0].map((x) => x.json.id), ['a', 'b']);
	assert.equal(c.calls[1].qs.after, 'k1');
	assert.equal(c.state.after, 'k3');
	const e = context({ events: ['completion.accepted'] }, (o, n) => (n === 1 ? { events: [], next_after: null, has_more: false } : { events: [{ id: 'first' }], next_after: 'k', has_more: false }));
	assert.equal(await poll(e), null);
	assert.equal((await poll(e))[0][0].json.id, 'first');
	const m = context({ events: ['completion.accepted'] }, () => ({ events: [{ id: 'old' }] }), { mode: 'manual' });
	assert.equal((await poll(m))[0].length, 1);
	assert.deepEqual(m.state, {});
});
