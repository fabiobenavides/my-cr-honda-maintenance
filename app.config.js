// Without a Pages base path, keep app.json unchanged for native and root web builds.
module.exports = ({ config }) => {
  const baseUrl = process.env.HONDA_WEB_BASE_PATH?.trim().replace(/\/+$/, '');
  if (!baseUrl) return config;
  if (!/^\/[A-Za-z0-9._-]+$/.test(baseUrl) || baseUrl === '/.' || baseUrl === '/..') {
    throw new Error('HONDA_WEB_BASE_PATH must be a single path segment such as /my-cr-honda-maintenance.');
  }
  return {
    ...config,
    experiments: { ...config.experiments, baseUrl },
  };
};
