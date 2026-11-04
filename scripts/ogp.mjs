import { execFileSync } from 'node:child_process';
import { access, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { root, pages, languages, projects, content } from './build.mjs';

// Regenerate only when copy or icons change. Normal builds use the committed PNGs.
const font = process.env.OGP_FONT || '/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc';
await access(font);
const output = join(root, 'assets/og');
await mkdir(output, { recursive: true });
const icons = await readdir(join(root, 'assets/projects'));
function wrap(text, limit) {
  const words = text.includes(' ') ? text.split(' ') : [...text];
  const spacer = text.includes(' ') ? ' ' : '';
  const lines = [''];
  for (const word of words) {
    const last = lines.length - 1;
    if ((lines[last] + spacer + word).length > limit && lines[last]) lines.push(word);
    else lines[last] += (lines[last] ? spacer : '') + word;
  }
  return lines;
}
for (const page of pages) {
  for (const language of languages) {
    const data = await content(page, language);
    const title = data.title.split('\n');
    const subtitle = page === 'home' ? data.lead.split('\n')[0] : data.tagline || data.description;
    const subtitleLines = wrap(subtitle, language === 'ja' ? 33 : 65).slice(0, 3);
    const args = ['-size', '1200x630', 'xc:white', '-font', font, '-fill', '#222222', '-pointsize', '32', '-annotate', '+72+88', 'dotpx'];
    const titleSize = title.some(line => line.length > 28) ? '48' : '60';
    title.forEach((line, index) => args.push('-pointsize', titleSize, '-annotate', `+72+${245 + index * 86}`, line));
    subtitleLines.forEach((line, index) => args.push('-fill', '#666666', '-pointsize', '26', '-annotate', `+72+${title.length > 1 ? 412 + index * 42 : 342 + index * 42}`, line));
    args.push('-stroke', '#e7e7e7', '-strokewidth', '1', '-draw', 'line 72,534 1128,534', '-stroke', 'none', '-fill', '#737373', '-pointsize', '22', '-annotate', '+72+580', 'dotpx.com', '-gravity', 'southeast', '-annotate', '+72+43', 'zoome LLC', '-gravity', 'northwest');
    if (projects.includes(page)) {
      const icon = join(root, 'assets/projects', icons.find(name => name.startsWith(page + '.')));
      args.push('(', icon, '-resize', '104x104', ')', '-geometry', '+1024+58', '-composite');
    }
    args.push('-strip', '-define', 'png:color-type=2', join(output, `${page}-${language}.png`));
    execFileSync('magick', args, { stdio: 'pipe' });
  }
}
console.log(`Created ${pages.length * languages.length} OGP images without image generation services`);
