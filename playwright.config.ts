// 화면 확인 E2E (ADR-0008). 빌드한 사이트를 next start로 띄워 헤드리스 Chromium으로 검사한다.
// 로컬: npm run test:e2e (빌드 후 실행) / CI: 빌드 단계 뒤에 npx playwright test
import { defineConfig, devices } from "@playwright/test";

const PORT = 3210;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    // 기본은 움직임 줄이기라 첫 화면의 마지막 장면을 바로 본다. 움직임은 e2e/intro.spec.ts에서만 켠다.
    reducedMotion: "reduce",
    // 헤드리스 Chromium은 글꼴 힌팅을 full로 덮어써, 리눅스(CI)에서 글자 폭을 정수 px로 반올림한다(Geist Mono 11px 6.6 → 7px).
    // 맥과 실제 휴대폰은 반올림하지 않으므로, 안드로이드 Chrome과 같은 slight로 맞춰 CI도 같은 폭으로 줄바꿈을 잰다.
    // 맥에서는 글자를 CoreText가 재므로 바뀌는 것이 없다(docs/guide/E2E_CI_글자_폭_20261220.md).
    launchOptions: { args: ["--font-render-hinting=slight"] },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true },
    },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
