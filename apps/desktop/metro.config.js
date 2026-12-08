const path = require("node:path");
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

// bun の workspace（node_modules はリポジトリ直下に平らに置く）を見る。解決は React Native の CLI の既定
// （Mac では react-native を react-native-macos に置き換える）のまま使う。
const workspaceRoot = path.resolve(__dirname, "../..");

module.exports = mergeConfig(getDefaultConfig(__dirname), {
  watchFolders: [workspaceRoot],
  resolver: { nodeModulesPaths: [path.join(workspaceRoot, "node_modules")] },
});
