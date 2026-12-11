import {defineConfig} from '@playwright/test';

const port = 4197;
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: './tests/kaoly', testMatch: 'asset-library.spec.mjs', workers: 1,
  outputDir: 'test-results/kaoly-library',
  use: {baseURL, browserName:'chromium', trace:'retain-on-failure',
    launchOptions: {args:['--enable-unsafe-swiftshader']}},
  webServer: {command:'node tools/site/e2e-server.mjs', env:{E2E_PORT:String(port)}, url:baseURL}
});
