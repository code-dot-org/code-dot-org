// Runs a rendered CloudFront Function against a list of viewer requests.
// Reads {source, store, requests} as JSON on stdin and writes one result per
// request as JSON on stdout. `store` stands in for the KeyValueStore:
// {data: {key: value}, failing: [key, ...]}, where '*' fails every key.
const fs = require("fs");
const vm = require("vm");

function fakeKeyValueStore(store) {
  const data = store.data || {};
  const failing = store.failing || [];
  const check = (key) => {
    if (failing.includes("*") || failing.includes(key)) {
      throw new Error("KeyValueStore unavailable");
    }
  };
  return {
    async get(key) {
      check(key);
      if (!Object.prototype.hasOwnProperty.call(data, key)) {
        throw new Error(`Key ${key} not found`);
      }
      return data[key];
    },
    async exists(key) {
      check(key);
      return Object.prototype.hasOwnProperty.call(data, key);
    },
  };
}

function load(source, store) {
  const kvs = fakeKeyValueStore(store || {});
  const context = vm.createContext({
    require(name) {
      if (name !== "cloudfront") {
        throw new Error(`unexpected module ${name}`);
      }
      return { kvs: () => kvs };
    },
  });
  vm.runInContext(source, context);
  return context.handler;
}

function viewerRequest(request) {
  return {
    method: request.method || "GET",
    uri: request.uri || "/",
    querystring: {},
    headers: request.headers || {},
    cookies: request.cookies || {},
  };
}

(async () => {
  const input = JSON.parse(fs.readFileSync(0, "utf8"));
  const handler = load(input.source, input.store);
  const results = [];
  for (const request of input.requests) {
    const result = await handler({
      version: "1.0",
      context: { eventType: "viewer-request", distributionId: request.distributionId || "PILOT" },
      viewer: { ip: request.viewerIp || "192.0.2.1" },
      request: viewerRequest(request),
    });
    results.push(JSON.parse(JSON.stringify(result)));
  }
  process.stdout.write(JSON.stringify(results));
})().catch((error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exit(1);
});
