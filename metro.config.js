const { getDefaultConfig } = require("expo/metro-config");
const { withRorkMetro } = require("@rork-ai/toolkit-sdk/metro");
const path = require("path");

const config = getDefaultConfig(__dirname);

config.resolver = {
  ...config.resolver,
  blockList: [
    /\.cache\/.*/,
    /node_modules\/resolve\/test\/.*/,
  ],
  extraNodeModules: {
    "@opentelemetry/api": path.resolve(__dirname, "stubs/opentelemetry-api.js"),
  },
};

config.watchFolders = [__dirname];

module.exports = withRorkMetro(config);
