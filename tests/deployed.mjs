import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localManifest } from '../scripts/deploy.mjs';

const site=process.env.DEPLOYED_URL ?? 'https://xiaoman-slide.xudongdedong.workers.dev/';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const assets=await localManifest(root);
const checks=[];
for(const [file,digest] of Object.entries(assets)) {
  const response=await fetch(new URL(file==='index.html'?'':file,site),{redirect:'error',headers:{'User-Agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'},signal:AbortSignal.timeout(20000)});
  const data=await response.arrayBuffer();
  const actual=createHash('sha256').update(Buffer.from(data)).digest('hex');
  assert.equal(response.status,200,`${file} 返回 ${response.status}`);
  assert.equal(actual,digest,`${file} 线上字节或内容不同`);
  checks.push({file,status:response.status,bytes:data.byteLength,sha256:actual});
}
await mkdir(resolve(root,'docs/evidence'),{recursive:true});
await writeFile(resolve(root,'docs/evidence/public-response.json'),JSON.stringify({url:site,date:new Date().toISOString(),checks},null,2)+'\n');
console.log('全部源码静态文件返回 200，且字节散列与当前产物匹配：',checks.length);
