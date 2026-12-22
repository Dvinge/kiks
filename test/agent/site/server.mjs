// A small Danish shop. Run: node server.mjs (PORT, default 8770)
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

/** Baskets by session id, kept in memory. @type {Map<string, string[]>} */
const baskets = new Map();

createServer(async (req, res) => {
  let sid = req.headers.cookie?.match(/(?:^|; )sid=([\w-]+)/)?.[1];
  if (!sid || !baskets.has(sid)) {
    sid = randomUUID();
    baskets.set(sid, []);
    res.setHeader('set-cookie', `sid=${sid}; Path=/; HttpOnly; SameSite=Lax`);
  }
  if (req.method === 'POST' && req.url === '/basket') baskets.get(sid)?.push('kop');
  const count = String(baskets.get(sid)?.length);
  const html = await readFile(new URL('index.html', import.meta.url), 'utf8');
  res.setHeader('content-type', 'text/html').end(html.replace('{{COUNT}}', count));
}).listen(Number(process.env.PORT ?? 8770));
