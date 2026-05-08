const { getDefaultConfig } = require("expo/metro-config");
const { withRorkMetro } = require("@rork-ai/toolkit-sdk/metro");
const path = require("path");

const config = getDefaultConfig(__dirname);

const BLOCKLIST_PATTERNS = [
  /\.cache\/.*/,
  /node_modules\/.*\/node_modules\/.*\/node_modules\/.*/,
  /node_modules\/resolve\/test\/.*/,
  /node_modules\/.*\/android\/.*/,
  /node_modules\/.*\/ios\/.*/,
  /node_modules\/.*\/cpp\/.*/,
  /node_modules\/.*\/\.git\/.*/,
  /node_modules\/@opentelemetry\/.*/,
];

config.resolver = {
  ...config.resolver,
  blockList: BLOCKLIST_PATTERNS,
};

config.watchFolders = [__dirname];

module.exports = withRorkMetro(config);
