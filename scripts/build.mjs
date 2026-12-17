import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const assets=['engine.js','persistence.js','styles.css','src/app.js','public/favicon.svg'];
export async function build({quiet=false}={}) {
  const html=await readFile(resolve(root,'index.html'),'utf8');
  if(/\.github\.io/.test(html)) throw new Error('线上源站链接不能由本地模块写死。');
  let prod=html.replace(/<head>/,`<head>
  <link rel="canonical" href="https://xiaoman-slide.xudongdedong.workers.dev/">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="zh_CN">
  <meta property="og:title" content="小满 · 数字华容道">
  <meta property="og:description" content="把顺序，一点点挪回来。3×3 与 4×4，打开即玩。">
  <meta property="og:url" content="https://xiaoman-slide.xudongdedong.workers.dev/">
  <meta name="twitter:card" content="summary">
  <meta name="application-name" content="小满">`)
    .replace('id="source-link" rel="noopener">','id="source-link" rel="noopener" href="__SOURCE_REPOSITORY__">');
  const repository=(await readFile(resolve(root,'.release','repository.txt'),'utf8').catch(()=>'')).trim();
  if(/^https:\/\/github\.com\/[a-zA-Z0-9-]+\/[a-zA-Z0-9-]+$/.test(repository)) prod=prod.replace('__SOURCE_REPOSITORY__',repository);
  else prod=prod.replace('href="__SOURCE_REPOSITORY__"','href="https://github.com/"');
  await rm(resolve(root,'dist'),{recursive:true,force:true});
  await mkdir(resolve(root,'dist'),{recursive:true});
  const files=new Set(['index.html',...assets]);
  for(const rel of files) {
    const target=resolve(root,'dist',rel);
    await mkdir(dirname(target),{recursive:true});
    const content=rel==='index.html' ? Buffer.from(prod) : await readFile(resolve(root,rel));
    await writeFile(resolve(root,'dist',rel),content);
  }
  const built=await readFile(resolve(root,'dist','index.html'),'utf8');
  if(built.includes('__SOURCE_REPOSITORY__')) throw new Error('构建后仍残留仓库链接占位符。');
  if(/^https:\/\/github\.com\/[a-zA-Z0-9-]+\/[a-zA-Z0-9-]+$/.test(repository)
    && !built.includes(`id="source-link" rel="noopener" href="${repository}"`)) throw new Error('构建后源码链接未写入。');
}
if(resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)) await build();
