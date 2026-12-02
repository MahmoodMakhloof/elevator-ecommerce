module.exports = function (api) {
  api.cache(true);
  // babel-preset-expo already includes the expo-router transform.
  return { presets: ['babel-preset-expo'] };
};
