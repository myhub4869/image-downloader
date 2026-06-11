const path = require('path');
const fs = require('fs');

const envPath = path.join(__dirname, '.env');
require('dotenv').config({ path: envPath });

const puppeteer = require('puppeteer');

const CONFIG = {
  loginUrl: 'http://localhost/login',
  targetUrlTemplate: 'http://localhost/storage/users/{id}/profile.png',
  defaultUrl: 'http://localhost/storage/users/default/profile.png',
  startIndex: 1,
  padLength: 4,
  username: process.env.LOGIN_USERNAME,
  password: process.env.LOGIN_PASSWORD,
  saveDir: './downloaded_images',
  waitMs: 1000,
};

// 起動時に環境変数チェック
if (!CONFIG.username || !CONFIG.password) {
  const envExists = fs.existsSync(envPath);
  const envSize = envExists ? fs.statSync(envPath).size : 0;
  console.error('エラー: LOGIN_USERNAME / LOGIN_PASSWORD が設定されていません');
  if (!envExists) {
    console.error(`  .env が見つかりません: ${envPath}`);
  } else if (envSize === 0) {
    console.error(`  .env が空です (0 bytes): ${envPath}`);
    console.error('  エディタで内容を保存してから再実行してください');
  } else {
    console.error('  docker-compose.yml の env_file 設定、または .env のキー名を確認してください');
  }
  process.exit(1);
}

// =============================
// URL生成
// =============================
const buildUrl = (index) =>
  CONFIG.targetUrlTemplate.replace(
    '{id}',
    String(index).padStart(CONFIG.padLength, '0')
  );

// =============================
// 画像保存
// =============================
async function saveImage(response, filename) {
  const contentType = response.headers()['content-type'] || '';
  if (!contentType.startsWith('image/')) {
    console.log(`スキップ: image/* 以外のContent-Type (${contentType})`);
    return false;
  }
  const buffer = await response.buffer();
  const savePath = path.join(CONFIG.saveDir, filename);
  fs.writeFileSync(savePath, buffer);
  console.log(`✅ 保存: ${savePath} (${buffer.length} bytes)`);
  return true;
}

// =============================
// メイン処理
// =============================
(async () => {
  // 保存先ディレクトリ作成
  if (!fs.existsSync(CONFIG.saveDir)) {
    fs.mkdirSync(CONFIG.saveDir, { recursive: true });
  }

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  const page = await browser.newPage();

  try {
    // ----- ① ログイン -----
    console.log('ログイン中...');
    await page.goto(CONFIG.loginUrl);
    await page.type('#username', CONFIG.username);
    await page.type('#password', CONFIG.password);
    await page.click('#login-button');
    await page.waitForNavigation();
    console.log('ログイン完了');

    // ----- ② default画像を保存 -----
    console.log('\ndefault画像を取得中...');
    const defaultRes = await page.goto(CONFIG.defaultUrl);
    if (defaultRes.status() === 200) {
      await saveImage(defaultRes, 'image_default.png');
    } else {
      console.log(`default画像が見つかりません (${defaultRes.status()})`);
    }

    await new Promise(r => setTimeout(r, CONFIG.waitMs));

    // ----- ③ 連番ループ -----
    let index = CONFIG.startIndex;

    while (true) {
      const targetUrl = buildUrl(index);
      console.log(`\nアクセス中: ${targetUrl}`);

      const response = await page.goto(targetUrl, { waitUntil: 'networkidle2' });
      const status = response.status();
      console.log(`ステータス: ${status}`);

      if (status === 404) {
        console.log(`404検出 (index: ${index}) — ループ終了`);
        break;
      }

      if (status >= 400) {
        console.log(`エラーステータス ${status} — ループ終了`);
        break;
      }

      const filename = `image_${String(index).padStart(CONFIG.padLength, '0')}.png`;
      await saveImage(response, filename);

      index++;
      await new Promise(r => setTimeout(r, CONFIG.waitMs));
    }

    console.log(`\n完了！default + 連番 ${index - CONFIG.startIndex} 件を保存`);

  } catch (err) {
    console.error('エラー発生:', err.message);
  } finally {
    await browser.close();
  }
})();