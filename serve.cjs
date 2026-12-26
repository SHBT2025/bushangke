// Clayground Brawl 本地试玩服务器（零依赖，只用 Node 自带模块）
// 用法：node serve.cjs [端口] [--no-open]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const root = __dirname;
const startPort = Number(process.argv[2]) || 8787;
const noOpen = process.argv.includes('--no-open');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
};

function makeServer() {
  return http.createServer((req, res) => {
    try {
      let p = decodeURIComponent((req.url || '/').split('?')[0]);
      if (p === '/' || p === '') p = '/index.html';
      const fp = path.normalize(path.join(root, p));
      if (fp !== root && !fp.startsWith(root + path.sep)) {
        res.writeHead(403); res.end('forbidden'); return;
      }
      fs.stat(fp, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
        });
        fs.createReadStream(fp).pipe(res);
      });
    } catch (e) {
      res.writeHead(500); res.end('server error: ' + e.message);
    }
  });
}

function listen(port, triesLeft) {
  const srv = makeServer();
  srv.once('error', (e) => {
    if (e.code === 'EADDRINUSE' && triesLeft > 0) {
      listen(port + 1, triesLeft - 1);
    } else {
      console.error('启动失败:', e.message);
      process.exit(1);
    }
  });
  srv.listen(port, '127.0.0.1', () => {
    const url = 'http://127.0.0.1:' + port + '/index.html';
    console.log('');
    console.log('  Clayground Brawl 本地试玩已启动： ' + url);
    console.log('  保持这个窗口开着；关闭窗口（或按 Ctrl+C）即可停止。');
    console.log('');
    if (!noOpen) {
      const cmd = process.platform === 'win32' ? 'start "" "' + url + '"'
        : process.platform === 'darwin' ? 'open "' + url + '"'
        : 'xdg-open "' + url + '"';
      exec(cmd);
    }
  });
}

listen(startPort, 20);