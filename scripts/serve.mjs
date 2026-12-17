import { fileURLToPath } from 'node:url';
import { startServer } from '../tests/support.mjs';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const server = await startServer(Number(process.env.PORT) || 4173);
  console.log(`小满 · 数字华容道 \nhttp://127.0.0.1:${server.address().port}`);
}
