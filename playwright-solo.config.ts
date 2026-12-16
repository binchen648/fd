import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
 testDir:'./e2e',timeout:65000,workers:1,
 use:{baseURL:'http://127.0.0.1:3013',trace:'retain-on-failure'},
 projects:[{name:'chromium',use:{...devices['Desktop Chrome']}}],
 webServer:{command:'npm run dev --workspace @fd/client -- --host 127.0.0.1 --port 3013 --strictPort',url:'http://127.0.0.1:3013',reuseExistingServer:false,timeout:30000},
});
