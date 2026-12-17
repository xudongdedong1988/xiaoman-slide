#!/usr/bin/env node
/**
 * 拿到 GitHub 授权后，把已经提交且验证过的 main 发布到 PUBLIC GitHub 仓库。
 *
 * 用法：GITHUB_TOKEN=... node scripts/publish-github.mjs [仓库名]
 * 令牌只从环境变量读，不写入磁盘、不放进 remote URL，也不打印。
 * 不覆盖已存在的同名仓库；避免误改用户已有的 GitHub 项目。
 */
import { mkdtemp, mkdir, writeFile, rm, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
if (!token) {
  console.error('没有读取到 GITHUB_TOKEN。请先在浏览器登录 GitHub 并告知助手，或设置只属于你的令牌后重试。');
  process.exit(2);
}
const name = process.argv[2] || 'xiaoman-slide';
if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(name)) throw new Error('仓库名只能是小写字母、数字和连字符。');
const headers = { Authorization:`Bearer ${token}`, Accept:'application/vnd.github+json', 'X-GitHub-Api-Version':'2022-11-28', 'User-Agent':'xiaoman-slide-publisher' };
async function github(method, path, body) {
  const response = await fetch(`https://api.github.com${path}`, {method, headers, body:body ? JSON.stringify(body) : undefined});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data.message === 'string' ? data.message : 'GitHub API 请求失败';
    throw new Error(`${method} ${path}: HTTP ${response.status} ${message}`);
  }
  return {status:response.status, data};
}

const me = (await github('GET','/user')).data;
if (!me.login) throw new Error('没有取得 GitHub 登录名');
const existing = await github('GET',`/repos/${encodeURIComponent(me.login)}/${name}`).catch(error => error.message.includes('HTTP 404') ? null : Promise.reject(error));
if (existing) throw new Error(`GitHub 上已经存在 ${me.login}/${name}。为了不覆盖已有项目，已停止；请换一个仓库名。`);
const created = await github('POST','/user/repos',{
  name, description:'小满 · 数字华容道：打开就玩的静态解谜游戏', homepage:'https://xiaoman-slide.xudongdedong.workers.dev/',
  private:false, has_issues:true, has_wiki:false, auto_init:false,
});
const htmlUrl = created.data.html_url;
if (!htmlUrl || created.data.private !== false) throw new Error('GitHub 未确认创建公开仓库；已停止推送。');

let origin = spawnSync('git',['remote','get-url','origin'],{cwd:root,encoding:'utf8'});
if (origin.status !== 0) spawnSync('git',['remote','add','origin',`${htmlUrl}.git`],{cwd:root,stdio:'inherit'});
else if (origin.stdout.trim() !== `${htmlUrl}.git` && origin.stdout.trim().replace(/\.git$/,'') !== htmlUrl) throw new Error('已经存在不同的 origin，未改写。请先确认后再继续。');

const directory = await mkdtemp(join(tmpdir(),'xiaoman-github-'));
const askpass = join(directory,'askpass.sh');
try {
  await writeFile(askpass,'#!/bin/sh\ncase "$1" in *Username*) printf "%s\\n" x-access-token;; *) printf "%s\\n" "$GITHUB_TOKEN";; esac\n',{mode:0o700});
  await chmod(askpass,0o700);
  const pushed = spawnSync('git',['push','-u','origin','main'],{cwd:root,stdio:'inherit',env:{...process.env,GITHUB_TOKEN:token,GIT_ASKPASS:askpass,GIT_TERMINAL_PROMPT:'0'}});
  if (pushed.status !== 0) throw new Error('git push 失败；仓库可能是空的，需要授权后重新运行。');
} finally { await rm(directory,{recursive:true,force:true}); }

await mkdir(join(root,'.release'),{recursive:true});
await writeFile(join(root,'.release','repository.txt'),htmlUrl+'\n');
for (const args of [['scripts/build.mjs'],['scripts/check.mjs']]) {
  const result=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});
  if (result.status!==0) throw new Error(`发布后检查失败：${args.join(' ')}`);
}
const deployed=spawnSync('wrangler',['deploy'],{cwd:root,stdio:'inherit'});
if (deployed.status!==0) throw new Error('仓库已推送，但 cloudflare 重新部署失败；执行 wrangler deploy 即可重试。');
console.log(`公开仓库已创建并推送：${htmlUrl}`);
console.log('线上页脚已重新构建；已尝试部署到 Cloudflare。请再跑公开验收以更新证据。');
