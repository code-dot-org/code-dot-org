'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, generateKeyPairSync, sign } = require('node:crypto');
const { CognitoJwtVerifier } = require('aws-jwt-verify');
const { buildGate } = require('./index');

const pool = 'us-east-1_Example';
const issuer = 'https://cognito-idp.us-east-1.amazonaws.com/' + pool;
const host = 'test-studio.code.org';
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const verifier = CognitoJwtVerifier.create({
  userPoolId: pool,
  tokenUse: 'access',
  clientId: null,
});
verifier.cacheJwks({
  keys: [
    {
      ...publicKey.export({ format: 'jwk' }),
      alg: 'RS256',
      kid: 'fixture',
      use: 'sig',
    },
  ],
});
const check = verifier.verify.bind(verifier);
function token(extra = {}) {
  const payload = {
    iss: issuer,
    client_id: 'browser',
    token_use: 'access',
    sub: 'staff',
    scope: 'openid',
    'cognito:groups': ['staff'],
    exp: Math.floor(Date.now() / 1000) + 300,
    ...extra,
  };
  const encoded = [{ kid: 'fixture', alg: 'RS256' }, payload]
    .map((x) => Buffer.from(JSON.stringify(x)).toString('base64url'))
    .join('.');
  return (
    encoded +
    '.' +
    sign('sha256', Buffer.from(encoded), privateKey).toString('base64url')
  );
}
const site = {
  groups: ['staff', 'pilot-partners'],
  browserClientId: 'browser',
  jobs: [
    {
      clientId: 'bot',
      scope: 'studio-edge/test-status',
      paths: ['/ui_test/status.html'],
      directories: ['/api/v1/test_logs/'],
    },
  ],
};
const config = {
  domain: 'https://pilot.auth.us-east-1.amazoncognito.com',
  sites: { [host]: site },
};
function event(uri, extra = {}, props = {}) {
  return {
    Records: [
      {
        cf: {
          request: {
            uri,
            method: 'GET',
            querystring: '',
            ...props,
            headers: { host: [{ value: host }], ...extra },
          },
        },
      },
    ],
  };
}
const gate = buildGate(config, check);
const cookieHeader = (value) => ({ cookie: [{ value }] });
test('unsigned HTML redirects to managed sign-in with PKCE and host-only transaction cookie', async () => {
  const initial = await gate(
    event(
      '/lesson',
      { accept: [{ value: 'text/html' }] },
      { querystring: 'lang=en' },
    ),
  );
  assert.equal(initial.status, '302');
  const target = new URL(initial.headers.location[0].value);
  assert.equal(target.origin, config.domain);
  const txCookie = initial.headers['set-cookie'][0].value;
  assert.match(txCookie, /; Path=\/; Secure; HttpOnly; SameSite=Lax/);
  const exchange = async (_domain, params) => {
    assert.equal(
      createHash('sha256').update(params.code_verifier).digest('base64url'),
      target.searchParams.get('code_challenge'),
    );
    assert.equal(params.redirect_uri, 'https://' + host + '/_edge/callback');
    return token();
  };
  const callback = buildGate(config, check, exchange);
  const cb = (state) =>
    callback(
      event('/_edge/callback', cookieHeader(txCookie.split(';')[0]), {
        querystring: 'code=fixture&state=' + state,
      }),
    );
  assert.equal((await cb('different')).status, '403');
  const ok = await cb(target.searchParams.get('state'));
  assert.equal(
    ok.headers.location[0].value,
    'https://' + host + '/lesson?lang=en',
  );
  assert.match(ok.headers['set-cookie'][1].value, /^__Host-edge-session=/);
});
test('both entitled users pass with edge secrets stripped and Studio credentials preserved', async () => {
  for (const group of site.groups) {
    const h = {
      ...cookieHeader(
        'rack.session=studio; __Host-edge-login=temp; __Host-edge-session=' +
          token({ 'cognito:groups': [group] }),
      ),
      authorization: [{ value: 'Bearer studio' }],
    };
    const out = await gate(event('/course', h));
    assert.equal(out.headers.cookie[0].value, 'rack.session=studio');
    assert.equal(out.headers.authorization[0].value, 'Bearer studio');
  }
});
test('wrong group, client, issuer, token type, expiry or signature cannot enter', async () => {
  for (const t of [
    token({ 'cognito:groups': ['other'] }),
    token({ client_id: 'other' }),
    token({ iss: 'other' }),
    token({ token_use: 'id' }),
    token({ exp: 1 }),
    token() + 'bad',
  ]) {
    assert.ok(
      ['401', '403'].includes(
        (await gate(event('/course', cookieHeader('__Host-edge-session=' + t))))
          .status,
      ),
    );
  }
  assert.equal(
    (await gate(event('/', { host: [{ value: 'studio.code.org' }] }))).status,
    '403',
  );
});
test('job token is bound to client, scope, host, method and path', async () => {
  const job = { client_id: 'bot', scope: 'studio-edge/test-status' };
  const header = (claims) => ({
    'x-studio-edge-token': [{ value: token(claims) }],
  });
  const success = await gate(
    event('/api/v1/test_logs/test/since/0', header(job)),
  );
  assert.ok(!success.status);
  const viaCookie = await gate(
    event(
      '/ui_test/status.html',
      cookieHeader('__Host-edge-job=' + token(job) + '; rack.session=keep'),
    ),
  );
  assert.equal(viaCookie.headers.cookie[0].value, 'rack.session=keep');
  assert.equal(
    (
      await gate(
        event('/private', cookieHeader('__Host-edge-job=' + token(job))),
      )
    ).status,
    '403',
  );
  assert.equal(success.headers['x-studio-edge-token'], undefined);
  for (const e of [
    event('/other', header(job)),
    event('/api/v1/test_logs/../private', header(job)),
    event('/api/v1/test_logs/%2e', header(job)),
    event('/ui_test/status.html', header(job), { method: 'POST' }),
    event(
      '/ui_test/status.html',
      header({ ...job, scope: 'studio-edge/pdf-read' }),
    ),
    event('/ui_test/status.html', header({ ...job, client_id: 'other' })),
    event('/ui_test/status.html', {
      ...header(job),
      host: [{ value: 'staging-studio.code.org' }],
    }),
  ]) {
    assert.equal((await gate(e)).status, '403');
  }
});
test('language variant receives application language while unsigned machine requests get no redirect', async () => {
  const normalize = (request, language) => {
    request.headers['accept-language'] = [{ value: language }];
  };
  const variant = buildGate(config, check, null, normalize);
  const ok = await variant(
    event(
      '/asset',
      cookieHeader('language_=fr; __Host-edge-session=' + token()),
    ),
  );
  assert.equal(ok.headers['accept-language'][0].value, 'fr');
  assert.equal((await variant(event('/asset'))).status, '401');
});
test('health checks and preflight preserve origin handling without admitting the following GET', async () => {
  assert.equal((await gate(event('/health_check'))).uri, '/health_check');
  const h = {
    origin: [{ value: 'https://example.org' }],
    'access-control-request-method': [{ value: 'GET' }],
  };
  assert.equal(
    (await gate(event('/asset', h, { method: 'OPTIONS' }))).method,
    'OPTIONS',
  );
  assert.equal((await gate(event('/asset', h))).status, '401');
  assert.equal(
    (await gate(event('/asset', {}, { method: 'OPTIONS' }))).status,
    '401',
  );
});
