'use strict';

const { randomBytes, createHash } = require('node:crypto');
const { CognitoJwtVerifier } = require('aws-jwt-verify');

const session = '__Host-edge-session';
const transaction = '__Host-edge-login';
const callbackPath = '/_edge/callback';
const jobHeader = 'x-studio-edge-token';
const jobCookie = '__Host-edge-job';

function cookie(name, value, seconds) {
  return {
    key: 'Set-Cookie',
    value:
      name +
      '=' +
      value +
      '; Max-Age=' +
      seconds +
      '; Path=/; Secure; HttpOnly; SameSite=Lax',
  };
}

function response(status, location, cookies = []) {
  const headers = {
    'cache-control': [{ value: 'no-store' }],
    'referrer-policy': [{ value: 'no-referrer' }],
  };
  if (location) headers.location = [{ value: location }];
  if (cookies.length) headers['set-cookie'] = cookies;
  return { status: String(status), headers };
}

function cookiesOf(request) {
  return (request.headers.cookie || [])
    .flatMap((h) => h.value.split(';'))
    .map((c) => c.trim())
    .filter(Boolean);
}

function valueOf(cookies, name) {
  const matches = cookies.filter((c) => c.startsWith(name + '='));
  return matches.length === 1 ? matches[0].slice(name.length + 1) : '';
}

function localPath(value) {
  return (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !/[\\\x00-\x20\x7f]/.test(value) &&
    value.length <= 1600
  );
}

function permittedJob(request, claims, jobs) {
  if (
    !['GET', 'HEAD'].includes(request.method) ||
    !/^\/[a-zA-Z0-9_./-]*$/.test(request.uri) ||
    request.uri
      .split('/')
      .some((segment) => segment === '.' || segment === '..') ||
    request.uri.includes('//')
  )
    return false;
  return jobs.some(
    (job) =>
      job.clientId === claims.client_id &&
      claims.scope?.split(' ').includes(job.scope) &&
      (job.paths.includes(request.uri) ||
        job.directories.some(
          (p) => p.length > 1 && p.endsWith('/') && request.uri.startsWith(p),
        )),
  );
}

function buildGate(config, verify, exchange, normalize) {
  return async (event) => {
    const request = event.Records[0].cf.request;
    const host = request.headers.host?.[0]?.value;
    if (!Object.hasOwn(config.sites, host)) return response(403);
    const site = config.sites[host];
    const redirectUri = 'https://' + host + callbackPath;
    const cookies = cookiesOf(request);
    const fromBrowser = (token) =>
      verify(token, { clientId: site.browserClientId });
    const allowed = (claims) =>
      claims['cognito:groups']?.some((group) => site.groups.includes(group));
    if (request.uri === callbackPath) {
      if (request.method !== 'GET') return response(405);
      try {
        const tx = JSON.parse(
          Buffer.from(valueOf(cookies, transaction), 'base64url').toString(),
        );
        const params = new URLSearchParams(request.querystring);
        if (
          !params.get('code') ||
          !tx.state ||
          params.get('state') !== tx.state ||
          !localPath(tx.path) ||
          !/^[A-Za-z0-9_-]{43}$/.test(tx.verifier)
        )
          return response(403);
        const token = await exchange(config.domain, {
          grant_type: 'authorization_code',
          client_id: site.browserClientId,
          redirect_uri: redirectUri,
          code: params.get('code'),
          code_verifier: tx.verifier,
        });
        const claims = await fromBrowser(token);
        if (!allowed(claims)) return response(403);
        const ttl = Math.min(900, claims.exp - Math.floor(Date.now() / 1000));
        return response(302, 'https://' + host + tx.path, [
          cookie(transaction, '', 0),
          cookie(session, token, ttl),
        ]);
      } catch {
        return response(403);
      }
    }
    const cookieToken = valueOf(cookies, jobCookie);
    const job =
      request.headers[jobHeader] ||
      (cookieToken ? [{ value: cookieToken }] : null);
    if (cookieToken && request.headers[jobHeader]) return response(403);
    const healthCheck =
      request.uri === '/health_check' &&
      !request.querystring &&
      ['GET', 'HEAD'].includes(request.method);
    const preflight =
      request.method === 'OPTIONS' &&
      !request.querystring &&
      request.headers.origin?.length === 1 &&
      request.headers['access-control-request-method']?.length === 1;
    if (job) {
      try {
        if (job.length !== 1 || !site.jobs.length) return response(403);
        const claims = await verify(job[0].value, {
          clientId: site.jobs.map((j) => j.clientId),
        });
        if (!permittedJob(request, claims, site.jobs)) return response(403);
      } catch {
        return response(403);
      }
      delete request.headers[jobHeader];
    } else if (!healthCheck && !preflight) {
      let claims;
      const token = valueOf(cookies, session);
      if (token) {
        try {
          claims = await fromBrowser(token);
        } catch {
          /* Expired browser sessions sign in again. */
        }
      }
      if (!claims) {
        if (
          request.method !== 'GET' ||
          !request.headers.accept?.some((h) => h.value.includes('text/html'))
        )
          return response(401);
        const verifier = randomBytes(32).toString('base64url');
        const state = randomBytes(24).toString('base64url');
        const path =
          request.uri + (request.querystring ? '?' + request.querystring : '');
        const tx = Buffer.from(
          JSON.stringify({
            state,
            verifier,
            path: localPath(path) ? path : '/',
          }),
        ).toString('base64url');
        const params = new URLSearchParams({
          client_id: site.browserClientId,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: 'openid',
          state,
          code_challenge_method: 'S256',
          code_challenge: createHash('sha256')
            .update(verifier)
            .digest('base64url'),
        });
        return response(302, config.domain + '/oauth2/authorize?' + params, [
          cookie(transaction, tx, 300),
        ]);
      }
      if (!allowed(claims)) return response(403);
    }
    const retained = cookies.filter(
      (c) =>
        !c.startsWith(session + '=') &&
        !c.startsWith(transaction + '=') &&
        !c.startsWith(jobCookie + '='),
    );
    delete request.headers.cookie;
    if (retained.length)
      request.headers.cookie = [{ key: 'Cookie', value: retained.join('; ') }];
    if (normalize) normalize(request, valueOf(retained, 'language_'));
    return request;
  };
}

let handlers;
function handlerFor(language) {
  return async (event) => {
    try {
      if (!handlers) {
        const config = require('./sites.json');
        const verifier = CognitoJwtVerifier.create({
          userPoolId: config.userPoolId,
          tokenUse: 'access',
          clientId: null,
        });
        const exchange = async (domain, params) => {
          const res = await fetch(domain + '/oauth2/token', {
            method: 'POST',
            body: new URLSearchParams(params),
            redirect: 'error',
            signal: AbortSignal.timeout(3000),
          });
          if (!res.ok) throw new Error('Token exchange failed');
          return (await res.json()).access_token;
        };
        const normalize = (r, languageCookie) => {
          const lookup = require('./language');
          r.headers['accept-language'] = [
            {
              key: 'Accept-Language',
              value:
                languageCookie ||
                lookup(
                  r.headers['accept-language']?.[0]?.value || '',
                  require('./tags.json'),
                  'en',
                ),
            },
          ];
        };
        handlers = [null, normalize].map((fn) =>
          buildGate(config, verifier.verify.bind(verifier), exchange, fn),
        );
      }
      return await handlers[language](event);
    } catch {
      return response(503);
    }
  };
}

exports.handler = handlerFor(0);
exports.withLanguage = handlerFor(1);
exports.buildGate = buildGate;
