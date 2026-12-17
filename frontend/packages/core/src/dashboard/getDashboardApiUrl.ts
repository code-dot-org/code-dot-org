import type {Environment} from '../environment';

export function getDashboardApiUrl(environment: Environment): string {
  switch (environment) {
    case 'adhoc':
      return window.location.origin;
    case 'development':
      // A Codespace serves Rails at the page's own address.
      return globalThis.location?.hostname.endsWith('.app.github.dev')
        ? globalThis.location.origin
        : 'http://localhost-studio.code.org:3000';
    case 'staging':
      return 'https://staging-studio.code.org';
    case 'levelbuilder':
      return 'https://levelbuilder-studio.code.org';
    case 'test':
      return 'https://test-studio.code.org';
    case 'production':
      return 'https://studio.code.org';
    default:
      throw new Error(`Unknown environment: ${environment}`);
  }
}
