#!/usr/bin/env node
// plugin-age: which WordPress plugins are closed, abandoned or falling behind? No dependencies. MIT.
import { readFileSync, readdirSync, statSync, existsSync, realpathSync } from 'node:fs'; import { join, basename } from 'node:path'; import { fileURLToPath } from 'node:url';

const API = 'https://api.wordpress.org/plugins/info/1.2/?action=plugin_information&request[slug]=';
const FIELDS = ['description', 'sections', 'short_description', 'tags', 'icons', 'banners', 'versions', 'ratings', 'contributors', 'screenshots', 'reviews'].map(f => `&request[fields][${f}]=0`).join('');
const UA = { 'user-agent': 'plugin-age (+https://github.com/sparrowplugins/plugin-age)' };
const major = v => (/^\d+\.\d+/.exec(v || '') || [''])[0];

/** Slugs from composer.json, a plugins folder, or lines of text. */
export function slugs(path) {
  if (statSync(path).isDirectory()) return readdirSync(path, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.')).map(d => d.name);
  const text = readFileSync(path, 'utf8'); return basename(path) === 'composer.json' ? fromComposer(text) : fromText(text);
}
export function fromComposer(text) { const j = JSON.parse(text); return Object.keys({ ...j.require, ...j['require-dev'] }).map(k => /^(?:wpackagist-plugin|wp-plugin)\/(.+)$/.exec(k)?.[1]).filter(Boolean); }
export const fromText = text => [...new Set(text.split(/[\r\n,]+/).map(l => l.trim()).filter(l => /^[a-z0-9][a-z0-9-]*$/.test(l) && l !== 'name'))];

/** wp: WordPress versions, newest first. years: how old is too old. */
export function verdict(p, wp, { years = 2, today = new Date() } = {}) {
  if (!p || (p.error && p.error !== 'closed')) return { v: 'unknown', why: 'not on WordPress.org' };
  if (p.error === 'closed') return { v: 'closed', why: `closed${p.closed_date ? ' on ' + p.closed_date : ''}${p.reason_text ? ', ' + p.reason_text : ''}` };
  const age = (today - Date.parse(p.last_updated.slice(0, 10))) / 315576e5, m = major(p.tested), i = wp.indexOf(m), behind = !m ? 0 : i >= 0 ? i : parseFloat(m) > parseFloat(wp[0]) ? 0 : wp.length;
  const why = `last update ${p.last_updated.slice(0, 10)}${m ? `, tested up to ${m}` : ''}`; return { v: age > years ? 'abandoned' : age > years / 2 || behind >= 3 ? 'watch' : 'ok', why };
}

async function get(url, tries = 3) { for (let t = 1; ; t++) { try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) }); if (r.ok || r.status === 404) return await r.json(); throw Error('HTTP ' + r.status); } catch (e) { if (t >= tries) throw Error(`WordPress.org did not answer (${e.message})`); await new Promise(ok => setTimeout(ok, 1000 * t)); } } }
export async function check(list, opt = {}, load = get) {
  const wp = [...new Set((await load('https://api.wordpress.org/core/version-check/1.7/')).offers.map(o => major(o.version)))].sort((a, b) => parseFloat(b) - parseFloat(a)), out = [], todo = [...list];
  await Promise.all(Array.from({ length: 5 }, async () => { for (let s; (s = todo.shift());) out.push({ slug: s, ...verdict(await load(API + encodeURIComponent(s) + FIELDS), wp, opt) }); }));
  const rank = ['closed', 'abandoned', 'watch', 'unknown', 'ok']; return out.sort((a, b) => rank.indexOf(a.v) - rank.indexOf(b.v) || a.slug.localeCompare(b.slug));
}

const HELP = `plugin-age [path] [options]

  path           a plugins folder, composer.json, or a file with one slug per line
                 (nothing = read the list from a pipe)
  --years=2      call a plugin abandoned after this many years without an update
  --ignore=a,b   leave these out
  --json         print JSON
  --warn         never fail, only report

Exit code 1 when a plugin is closed or abandoned, 2 when something went wrong.`;
async function main(argv) {
  const flag = Object.fromEntries(argv.filter(a => a.startsWith('--')).map(a => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; })), path = argv.find(a => !a.startsWith('-'));
  if (flag.help || argv.includes('-h') || (!path && process.stdin.isTTY)) return console.log(HELP), 0;
  const bad = Object.keys(flag).find(k => !['years', 'ignore', 'json', 'warn'].includes(k)); if (bad) throw Error(`unknown option --${bad}`);
  const years = flag.years === undefined ? 2 : Number(flag.years); if (!(years > 0)) throw Error('--years needs a number, like --years=2'); if (path && !existsSync(path)) throw Error(`${path} does not exist`);
  const skip = String(flag.ignore || '').split(','), list = (path ? slugs(path) : fromText(readFileSync(0, 'utf8'))).filter(s => !skip.includes(s)); if (!list.length) return console.log('No plugins found.'), 0;
  const res = await check(list, { years }), color = process.stdout.isTTY ? { closed: 31, abandoned: 31, watch: 33, ok: 32, unknown: 90 } : null, wide = Math.max(...res.map(r => r.slug.length));
  if (flag.json) console.log(JSON.stringify(res, null, 2)); else for (const r of res) { const t = r.v.padEnd(9); console.log(`${color ? `\x1b[${color[r.v]}m${t}\x1b[0m` : t}  ${r.slug.padEnd(wide)}  ${r.why}`); }
  const n = res.filter(r => r.v === 'closed' || r.v === 'abandoned').length; if (!flag.json) console.log(`\n${res.length} checked, ${n} to replace.`); return n && !flag.warn ? 1 : 0;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then(c => { process.exitCode = c; }, e => { console.error('plugin-age: ' + e.message); process.exitCode = 2; });
