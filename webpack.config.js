const createExpoWebpackConfigAsync = require('@expo/webpack-config');

module.exports = async function (env, argv) {
    const config = await createExpoWebpackConfigAsync(env, argv);

    // Alias react-native-maps to @teovilla/react-native-web-maps
    config.resolve.alias['react-native-maps'] = '@teovilla/react-native-web-maps';

    return config;
};
