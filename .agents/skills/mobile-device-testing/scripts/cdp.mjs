// Usage:
//   node cdp.mjs <port> eval <expression>
//   node cdp.mjs <port> eval-file <file>
//   node cdp.mjs <port> goto <url>
//
// Talks to the app's WebView through the DevTools protocol on
// localhost:<port> (see forward.sh). eval prints the expression's value as
// JSON, awaiting it if it is a promise; goto navigates and returns once a
// new document has loaded, at most 30 seconds, or at once for a navigation
// within the page, such as to a #fragment. Needs Node 22, or Node 20
// with --experimental-websocket.
import {readFileSync} from 'node:fs';

const COMMAND_TIMEOUT_MS = 10_000;
const LOAD_TIMEOUT_MS = 30_000;

const [port, command, argument] = process.argv.slice(2);
if (!port || !command || !argument) {
  console.error('usage: cdp.mjs <port> eval|eval-file|goto <argument>');
  process.exit(2);
}
if (typeof WebSocket === 'undefined') {
  console.error('no WebSocket: use Node 22, or node --experimental-websocket');
  process.exit(2);
}

// A session with the page in front. Navigating to another site can replace
// the page's DevTools target, ending the session, so each step opens its own.
async function connect() {
  const targets = await (await fetch(`http://localhost:${port}/json`)).json();
  const page = targets.find(target => target.type === 'page');
  if (!page) {
    throw new Error(`no page on port ${port}`);
  }
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('cannot connect to the page'));
  });
  let nextId = 0;
  // Commands awaiting an answer, by id: their answer handler and timeout.
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    pending.get(message.id)?.answer(message);
  };
  return {
    send(method, params = {}) {
      const id = ++nextId;
      socket.send(JSON.stringify({id, method, params}));
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`no answer to ${method}`));
        }, COMMAND_TIMEOUT_MS);
        pending.set(id, {
          timer,
          answer(message) {
            clearTimeout(timer);
            pending.delete(id);
            if (message.error) {
              reject(new Error(message.error.message));
            } else {
              resolve(message.result);
            }
          },
        });
      });
    },
    close() {
      for (const {timer} of pending.values()) {
        clearTimeout(timer);
      }
      pending.clear();
      socket.close();
    },
  };
}

async function evaluate(expression) {
  const session = await connect();
  try {
    const result = await session.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) {
      const description = result.exceptionDetails.exception?.description;
      throw new Error(description ?? result.exceptionDetails.text);
    }
    return result.result.value;
  } finally {
    session.close();
  }
}

const DOCUMENT_STATE =
  'JSON.stringify([performance.timeOrigin, document.readyState])';

async function navigate(url) {
  const [before] = JSON.parse(await evaluate(DOCUMENT_STATE));
  const session = await connect();
  let sameDocument = false;
  try {
    const result = await session.send('Page.navigate', {url});
    if (result.errorText) {
      throw new Error(result.errorText);
    }
    // Omitted for a navigation within the page, such as to a #fragment,
    // which loads no new document.
    sameDocument = !result.loaderId;
  } catch (error) {
    // The session ends when the navigation replaces the target; the load
    // is checked below.
    if (!/no answer/.test(error.message)) {
      throw error;
    }
  } finally {
    session.close();
  }
  if (sameDocument) {
    return;
  }
  const deadline = Date.now() + LOAD_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 500));
    try {
      const [origin, state] = JSON.parse(await evaluate(DOCUMENT_STATE));
      if (origin !== before && state === 'complete') {
        return;
      }
    } catch {
      // Between documents: try again.
    }
  }
  throw new Error(`no new document loaded within ${LOAD_TIMEOUT_MS / 1000} seconds`);
}

try {
  if (command === 'eval') {
    console.log(JSON.stringify(await evaluate(argument)));
  } else if (command === 'eval-file') {
    console.log(JSON.stringify(await evaluate(readFileSync(argument, 'utf8'))));
  } else if (command === 'goto') {
    await navigate(argument);
  } else {
    console.error(`unknown command ${command}`);
    process.exitCode = 2;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
