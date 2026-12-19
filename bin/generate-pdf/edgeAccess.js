// Trusted staging PDF worker only. Retrieve a five-minute token in the Node process.
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const staging = 'https://staging-studio.code.org';
function approvedOrigin(url) {
  const u = new URL(url);
  return u.origin === staging && !u.username && !u.password;
}

async function configureEdgeAccess(page, source) {
  if (!source || !approvedOrigin(source) || !process.env.EDGE_PDF_SECRET_ARN)
    return () => {};
  const domain = process.env.EDGE_COGNITO_DOMAIN || '';
  if (
    !/^https:\/\/[a-z0-9-]+\.auth\.us-east-1\.amazoncognito\.com$/.test(domain)
  )
    throw new Error('Invalid Cognito domain');
  const { stdout } = await promisify(execFile)('aws', [
    'secretsmanager',
    'get-secret-value',
    '--secret-id',
    process.env.EDGE_PDF_SECRET_ARN,
    '--query',
    'SecretString',
    '--output',
    'text',
  ]);
  const { userPoolClientId, clientSecretValue } = JSON.parse(stdout);
  const res = await fetch(domain + '/oauth2/token', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: {
      Authorization:
        'Basic ' +
        Buffer.from(userPoolClientId + ':' + clientSecretValue).toString(
          'base64',
        ),
    },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      scope: 'studio-edge/pdf-read',
    }),
  });
  if (!res.ok) throw new Error('PDF job token request failed');
  const { access_token: token } = await res.json();
  if (!token) throw new Error('Missing PDF job token');
  let failed = false;
  page.on('response', (result) => {
    if (
      approvedOrigin(result.url()) &&
      [401, 403, 503].includes(result.status())
    )
      failed = true;
  });
  await page.setCookie({
    name: '__Host-edge-job',
    value: token,
    url: staging + '/',
    path: '/',
    secure: true,
    httpOnly: true,
    sameSite: 'Strict',
  });
  return () => {
    if (failed)
      throw new Error('Protected PDF content could not be authorized');
  };
}

module.exports = { approvedOrigin, configureEdgeAccess };
