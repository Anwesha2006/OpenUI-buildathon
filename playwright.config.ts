import {defineConfig} from "@playwright/test"
export default defineConfig({testDir:"tests/browser",workers:1,timeout:90000,expect:{timeout:18000},use:{baseURL:process.env.TEST_URL||"http://127.0.0.1:3000",channel:"chrome",viewport:{width:1440,height:900},screenshot:"only-on-failure"}})
