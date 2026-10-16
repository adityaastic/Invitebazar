import fs from 'fs';
import path from 'path';

const BASE_URL = 'https://invitemaker.in';
const PUBLIC_DIR = path.join(process.cwd(), 'public');
const DATA_DIR = path.join(process.cwd(), 'src', 'data');

const PUBLIC_FILES = [
  '/logo/logo.png',
  '/logo/logoTransparent.png',
  '/logo/watermark.png',
  '/logo/watermark2.png',
  '/categories/wedding.jpg',
  '/categories/birthday.jpg',
  '/categories/baby-kids.jpg',
  '/categories/house-warming.jpg',
  '/howitowrk/works-1.png',
  '/howitowrk/works-2.png',
  '/howitowrk/works-3.png',
];

async function downloadFile(relPath) {
  const dest = path.join(PUBLIC_DIR, relPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (fs.existsSync(dest) && fs.statSync(dest).size > 100) {
    return;
  }
  try {
    const res = await fetch(`${BASE_URL}${relPath}`);
    if (!res.ok) {
      console.warn(`Failed to fetch ${relPath}: ${res.status}`);
      return;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(dest, buf);
    console.log(`Downloaded ${relPath} (${buf.length} bytes)`);
  } catch (err) {
    console.warn(`Error downloading ${relPath}:`, err.message);
  }
}

async function main() {
  await Promise.all(PUBLIC_FILES.map(downloadFile));
}

main();
