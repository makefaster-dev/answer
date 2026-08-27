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
 * Pre-compress static build assets at maximum quality so the server can
 * serve dense .br/.gz siblings instead of compressing at runtime with a
 * fast (low-quality) encoder.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const buildStatic = path.resolve(__dirname, '../build/static');
const exts = new Set(['.js', '.css', '.svg', '.json', '.txt']);
// Source maps are large and only fetched by devtools; skip them.
const skipSuffixes = ['.map', '.br', '.gz'];

let files = 0;
let rawTotal = 0;
let brTotal = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(p);
      continue;
    }
    if (skipSuffixes.some((s) => entry.name.endsWith(s))) continue;
    if (!exts.has(path.extname(entry.name))) continue;
    const raw = fs.readFileSync(p);
    const br = zlib.brotliCompressSync(raw, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: zlib.constants.BROTLI_MAX_QUALITY,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
      },
    });
    const gz = zlib.gzipSync(raw, { level: zlib.constants.Z_BEST_COMPRESSION });
    // Only keep siblings that actually save bytes.
    if (br.length < raw.length) fs.writeFileSync(`${p}.br`, br);
    if (gz.length < raw.length) fs.writeFileSync(`${p}.gz`, gz);
    files += 1;
    rawTotal += raw.length;
    brTotal += Math.min(br.length, raw.length);
  }
}

if (fs.existsSync(buildStatic)) {
  walk(buildStatic);
  console.log(
    `precompress: ${files} files, ${(rawTotal / 1024 / 1024).toFixed(1)}MB raw -> ${(brTotal / 1024 / 1024).toFixed(1)}MB brotli`,
  );
} else {
  console.warn('precompress: build/static not found, skipping');
}
