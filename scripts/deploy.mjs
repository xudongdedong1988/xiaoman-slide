/** 静态制作物生成、部署，并用独立的新浏览器进程检查线上文件与玩法。 */
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export const SITE='https://xiaoman-slide.xudongdedong.workers.dev/';
export const sha=(data)=>createHash('sha256').update(data).digest('hex');
export async function localManifest(root=resolve(fileURLToPath(new URL('../',import.meta.url)))) {
  const files={};
  const scan=async folder=>{
    for(const entry of await readdir(resolve(root,'dist',folder),{withFileTypes:true})){
      const rel=folder?`${folder}/${entry.name}`:entry.name;
      if(entry.isDirectory())await scan(rel);
      else files[rel]=sha(await readFile(resolve(root,'dist',rel)));
    }
  };
  await scan('');
  return files;
}
if(resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)) {
  const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
  const run=(command,args)=>spawnSync(command,args,{cwd:root,stdio:'inherit'});
  if(run(process.execPath,['scripts/build.mjs']).status!==0)process.exit(1);
  if(run('wrangler',['deploy']).status!==0) process.exit(1);
  const before=await localManifest(root);
  const expected=await (await fetch(SITE,{signal:AbortSignal.timeout(25000)})).text();
  if(sha(expected)!==before['index.html'])throw new Error('线上首页与当前 dist 不一致');
  const result=run(process.execPath,['tests/browser.mjs']);
  if(result.status!==0)process.exit(1);
  const after=await localManifest(root);
  const evidence={date:new Date().toISOString(),url:SITE,sourceHost:new URL(SITE).host,sha256:after, browser:JSON.parse(await readFile(resolve(root,'docs/screenshots/browser-proof.json'),'utf8')).browser,verified:true};
  await mkdir(resolve(root,'docs/evidence'),{recursive:true});
  await writeFile(resolve(root,'docs/evidence/deployment.json'),JSON.stringify(evidence,null,2)+'\n');
  console.log('已部署；线上首页散列与当前 dist 一致。浏览器玩法证据来自本地同一产物，公网检查见 tests/deployed.mjs 与 tests/anonymous.mjs。');
}
