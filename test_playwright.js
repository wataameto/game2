const { chromium } = require('playwright');
const path = require('path');

(async () => {
  console.log('Launching Chromium...');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  // ブラウザ側のコンソールログとエラーをキャッチ
  page.on('console', msg => {
    console.log(`[BROWSER LOG] ${msg.type()}: ${msg.text()}`);
  });
  
  page.on('pageerror', exception => {
    console.error(`[BROWSER ERROR] Uncaught exception: ${exception.message}`);
  });

  console.log('Navigating to http://127.0.0.1:8082 ...');
  await page.goto('http://127.0.0.1:8082');

  // ロビー画面の確認
  await page.waitForSelector('.btn-start.normal');
  console.log('Lobby screen loaded. Clicking start button...');
  
  // 「ふつう」ボタンをクリックして即時スタート
  await page.click('.btn-start.normal');
  
  // アニメーションとウェーブ開始のディレイを考慮して3秒待つ
  console.log('Waiting for game screen initialization...');
  await page.waitForTimeout(3000);

  // キャンバスをクリックして移動をトリガー (テスト用)
  console.log('Simulating click on canvas...');
  await page.mouse.click(200, 200);
  await page.waitForTimeout(500);

  // スクリーンショットの撮影パス (Geminiのアーティファクトディレクトリ)
  const screenshotPath = '/Users/user/.gemini/antigravity-cli/brain/ddf032ee-c073-49b0-9ddb-9994f11af016/screenshot.png';
  console.log(`Taking screenshot and saving to: ${screenshotPath}`);
  await page.screenshot({ path: screenshotPath });

  console.log('Test complete. Closing browser.');
  await browser.close();
})();
