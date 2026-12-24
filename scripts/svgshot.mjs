import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const p = await b.newPage({ viewport: { width: 1620, height: 1280 } });
await p.setContent('<body style="margin:0">' + readFileSync(process.argv[2], 'utf8'));
await p.screenshot({ path: process.argv[3] });
await b.close();
