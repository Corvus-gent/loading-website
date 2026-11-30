import {defineConfig,devices} from '@playwright/test';
// User-flow tests for /corgi/josh on every major engine and device class.
const chromiumMedia={launchOptions:{args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']}};
const firefoxMedia={launchOptions:{firefoxUserPrefs:{'media.navigator.streams.fake':true,'media.navigator.permission.disabled':true,'media.autoplay.default':0}}};
export default defineConfig({testDir:'./tests',testMatch:['josh.spec.mjs'],timeout:90000,retries:1,
 use:{baseURL:process.env.TEST_BASE_URL||'http://127.0.0.1:4177',trace:'retain-on-failure',screenshot:'on',video:'retain-on-failure'},
 reporter:[['list'],['html',{open:'never',outputFolder:'playwright-report-josh'}]],outputDir:'test-results-josh',
 webServer:process.env.TEST_BASE_URL?undefined:{command:'python3 -m http.server 4177',port:4177,reuseExistingServer:true},
 projects:[
  {name:'desktop-chrome',use:{...devices['Desktop Chrome'],...chromiumMedia}},
  {name:'desktop-edge',use:{...devices['Desktop Edge'],channel:undefined,...chromiumMedia}},
  {name:'desktop-firefox',use:{...devices['Desktop Firefox'],...firefoxMedia}},
  {name:'desktop-safari',use:{...devices['Desktop Safari']}},
  {name:'iphone-safari',use:{...devices['iPhone 14']}},
  {name:'android-chrome',use:{...devices['Pixel 7'],...chromiumMedia}},
  {name:'ipad-safari',use:{...devices['iPad Pro 11']}}
 ]});
