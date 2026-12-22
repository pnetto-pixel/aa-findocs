import {defineConfig} from "@playwright/test";
import {existsSync} from "node:fs";
const installed="C:/Program Files/Google/Chrome/Application/chrome.exe";
export default defineConfig({
  testDir:"./ui-tests",
  retries:0,
  workers:2,
  timeout:30000,
  use:{baseURL:"http://127.0.0.1:4410",viewport:{width:375,height:812},locale:"en-US",
    launchOptions:!process.env.CI && existsSync(installed)?{executablePath:installed}:{}},
  webServer:{command:"npm run preview -- --host 127.0.0.1 --port 4410 --strictPort",url:"http://127.0.0.1:4410",reuseExistingServer:false},
});
