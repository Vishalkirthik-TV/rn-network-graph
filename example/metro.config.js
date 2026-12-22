// Metro configuration for the example app.
//
// `rn-network-graph` is linked from the repository root (a junction on
// Windows, a symlink elsewhere). The root also has its own dev-only copies of
// React, React Native and react-native-svg for the library's tests. Metro
// follows the link to the real paths in `../dist`, so when the bundled
// library imports `react`, hierarchical lookup finds `../node_modules/react`
// instead of `./node_modules/react` — bundling two copies of React and
// failing at runtime with "Invalid hook call".
//
// Pin the shared peer dependencies to the example app's copies so the app and
// the linked library always resolve to a single instance.

const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const appEntry = path.join(projectRoot, 'index.ts');

const SHARED_PEERS = ['react', 'react-native', 'react-native-svg'];

const config = getDefaultConfig(projectRoot);

const baseResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const isSharedPeer = SHARED_PEERS.some(
    (name) => moduleName === name || moduleName.startsWith(`${name}/`),
  );

  // Resolve shared peers as if they were imported from the app itself.
  const resolveContext = isSharedPeer
    ? { ...context, originModulePath: appEntry }
    : context;

  if (typeof baseResolveRequest === 'function') {
    return baseResolveRequest(resolveContext, moduleName, platform);
  }
  return context.resolveRequest(resolveContext, moduleName, platform);
};

module.exports = config;
