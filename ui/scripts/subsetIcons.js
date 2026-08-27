/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

/**
 * Subset the icon font to the glyphs the app can actually reference so the
 * page does not download the full icon set on first load.
 *
 * Collection is deliberately over-inclusive: every string literal (and every
 * `bi-*` token) found in the frontend sources and server templates that names
 * an icon in the icon map is kept.
 */
const fs = require('fs');
const path = require('path');

const iconMap = require('bootstrap-icons/font/bootstrap-icons.json');
const srcDirs = [
  path.resolve(__dirname, '../src'),
  path.resolve(__dirname, '../template'),
];
const outDir = path.resolve(__dirname, '../src/assets/fonts');
const fontDir = path.resolve(
  __dirname,
  '../node_modules/bootstrap-icons/font/fonts',
);

const exts = new Set(['.ts', '.tsx', '.scss', '.html', '.yaml']);
const names = new Set();

function scanFile(p) {
  const text = fs.readFileSync(p, 'utf8');
  // bi-* class tokens
  for (const m of text.matchAll(/\bbi-([a-z0-9-]+)/g)) {
    if (iconMap[m[1]] !== undefined) names.add(m[1]);
  }
  // any quoted string literal that names an icon (covers <Icon name="x" />,
  // ternaries, config objects, i18n values)
  for (const m of text.matchAll(/["'`]([a-z0-9][a-z0-9 -]{0,60})["'`]/g)) {
    for (const tok of m[1].split(/\s+/)) {
      if (iconMap[tok] !== undefined) names.add(tok);
    }
  }
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue;
      walk(p);
    } else if (exts.has(path.extname(entry.name))) {
      scanFile(p);
    }
  }
}

async function main() {
  const subsetFont = require('subset-font');
  srcDirs.forEach(walk);
  const chars = [...names]
    .map((n) => String.fromCodePoint(iconMap[n]))
    .join('');
  fs.mkdirSync(outDir, { recursive: true });
  const source = fs.readFileSync(path.join(fontDir, 'bootstrap-icons.woff2'));
  for (const target of ['woff2', 'woff']) {
    const out = await subsetFont(source, chars, { targetFormat: target });
    fs.writeFileSync(path.join(outDir, `bootstrap-icons.${target}`), out);
    console.log(
      `subsetIcons: ${names.size} glyphs -> bootstrap-icons.${target} ${(out.length / 1024).toFixed(1)}KB (full: ${(source.length / 1024).toFixed(1)}KB)`,
    );
  }
}

main().catch((err) => {
  console.error('subsetIcons failed:', err);
  process.exit(1);
});
