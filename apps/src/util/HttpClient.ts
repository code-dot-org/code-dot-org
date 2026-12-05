import {
  AUTHENTICITY_TOKEN_HEADER,
  getAuthenticityToken,
} from './AuthenticityTokenStore';
import {fetchWithTimeout} from './fetchWithTimeout';

export type ResponseValidator<ResponseType> = (
  bodyJson: Record<string, unknown> | unknown[]
) => ResponseType;

export type GetResponse<ResponseType> = {
  value: ResponseType;
  response: Response;
};

// Narrow the type of an error to NetworkError
export function isNetworkError(error: unknown): error is NetworkError {
  return error instanceof NetworkError;
}

/**
 * Error thrown by these functions when the response is not ok, which includes a
 * reference to the response object.
 */
export class NetworkError extends Error {
  constructor(message: string, public response: Response) {
    super(message);
    this.name = 'NetworkError';

    // Needed for TypeScript to register this class correctly in ES5
    // https://github.com/Microsoft/TypeScript/wiki/Breaking-Changes#extending-built-ins-like-error-array-and-map-may-no-longer-work
    Object.setPrototypeOf(this, new.target.prototype);
  }

  getDetails() {
    const headers: {[key: string]: string} = {};
    this.response.headers.forEach((value, key) => {
      headers[key] = value;
    });

    return {
      status: this.response.status,
      statusText: this.response.statusText,
      url: this.response.url,
      type: this.response.type,
      headers,
    };
  }
}

/**
 * Get a JSON response from the given endpoint and
 * return it as the specified type. Can also perform
 * response validation if provided a validator function.
 */
async function fetchJson<ResponseType>(
  endpoint: string,
  init?: RequestInit,
  validator?: ResponseValidator<ResponseType>
): Promise<GetResponse<ResponseType>> {
  const response = await fetch(endpoint, init);
  if (!response.ok) {
    throw new NetworkError(
      response.status + ' ' + response.statusText,
      response
    );
  }

  const json = await response.json();
  let value: ResponseType = json;

  if (validator) {
    value = validator(json);
  }

  return {
    value,
    response,
  };
}

/**
 * Sends a request to the given endpoint. Adds the Rails authenticity
 * token if useAuthenticityToken is true.
 */
async function sendRequest(
  method: string,
  endpoint: string,
  body?: BodyInit,
  useAuthenticityToken = false,
  headers: Record<string, string> = {},
  timeoutMs?: number
): Promise<Response> {
  if (useAuthenticityToken) {
    const token = await getAuthenticityToken();
    headers[AUTHENTICITY_TOKEN_HEADER] = token;
  }
  const init = {method, body, headers};
  const response = await (timeoutMs
    ? fetchWithTimeout(endpoint, init, timeoutMs)
    : fetch(endpoint, init));
  if (!response.ok) {
    throw new NetworkError(
      response.status + ' ' + response.statusText,
      response
    );
  }

  return response;
}

/**
 * Performs a GET request to the given endpoint. Use {@link fetchJson}
 * to automatically unwrap the response JSON as a typed object.
 */
async function get(
  endpoint: string,
  useAuthenticityToken = false,
  headers: Record<string, string> = {}
): Promise<Response> {
  return sendRequest('GET', endpoint, undefined, useAuthenticityToken, headers);
}

async function put(
  endpoint: string,
  body?: BodyInit,
  useAuthenticityToken = false,
  headers: Record<string, string> = {},
  timeoutMs?: number
): Promise<Response> {
  return sendRequest(
    'PUT',
    endpoint,
    body,
    useAuthenticityToken,
    headers,
    timeoutMs
  );
}

async function post(
  endpoint: string,
  body?: BodyInit,
  useAuthenticityToken = false,
  headers: Record<string, string> = {},
  timeoutMs?: number
): Promise<Response> {
  return sendRequest(
    'POST',
    endpoint,
    body,
    useAuthenticityToken,
    headers,
    timeoutMs
  );
}

async function deleteRequest(
  endpoint: string,
  useAuthenticityToken = false,
  headers: Record<string, string> = {}
): Promise<Response> {
  return sendRequest(
    'DELETE',
    endpoint,
    undefined,
    useAuthenticityToken,
    headers
  );
}

export default {
  delete: deleteRequest,
  fetchJson,
  post,
  put,
  get,
};
