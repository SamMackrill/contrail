// Create or update the here.now site using the public here.now API. Node 22.12+; no external dependencies.
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configPath = join(root, 'here-now.json');
const cachePath = join(root, '.herenow', 'state.json');

const credentials =
  process.env.HERENOW_API_KEY?.trim() ||
  (await readFile(join(homedir(), '.herenow', 'credentials'), 'utf8')
    .then((s) => s.trim())
    .catch(() => ''));

if (!credentials) {
  throw new Error('Set HERENOW_API_KEY or save the account key in ~/.herenow/credentials.');
}

const headers = {
  Authorization: `Bearer ${credentials}`,
  'Content-Type': 'application/json',
  'X-HereNow-Client': 'contrail/repo-publish',
};

/** Send an authenticated request to the known here.now API origin. */
async function request(url, method = 'GET', body) {
  if (new URL(url).origin !== 'https://here.now') {
    throw new Error('Unexpected API destination.');
  }
  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(
      `here.now ${response.status}: ${result.code ?? ''} ${result.message ?? result.error ?? 'Request failed'}`
    );
  }
  return result;
}

const config = await readFile(configPath, 'utf8')
  .then((s) => JSON.parse(s))
  .catch(() => null);

const outputDirectory = config?.outputDirectory ?? 'dist';
if (outputDirectory !== 'dist') {
  throw new Error('Invalid here-now.json outputDirectory (expected "dist").');
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.md': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const files = new Map();

/** Recursively collect publishable files under dist/ (excluding dotfiles and .map sourcemaps). */
async function collect(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const relPath = prefix + entry.name;
    if (entry.isDirectory()) {
      await collect(join(directory, entry.name), relPath + '/');
    } else if (entry.isFile()) {
      if (entry.name.endsWith('.map')) continue;
      files.set(relPath, await readFile(join(directory, entry.name)));
    }
  }
}

await collect(join(root, outputDirectory));
if (!files.has('index.html')) {
  throw new Error('Build the application (npm run build) before publishing.');
}

const manifest = [...files].map(([path, bytes]) => ({
  path,
  size: bytes.length,
  contentType: types[extname(path).toLowerCase()] ?? 'application/octet-stream',
  hash: createHash('sha256').update(bytes).digest('hex'),
}));

const totalKb = Math.round(manifest.reduce((n, f) => n + f.size, 0) / 1024);
const cache = JSON.parse(await readFile(cachePath, 'utf8').catch(() => '{"publishes":{}}'));

let staged;
if (config?.slug) {
  if (!/^[a-z0-9-]+$/.test(config.slug)) {
    throw new Error('Invalid slug in here-now.json.');
  }
  const api = `https://here.now/api/v1/publish/${config.slug}`;
  const live = await request(api);
  const previous = cache.publishes?.[config.slug]?.versionId;
  if (previous && previous !== live.currentVersionId) {
    throw new Error(
      `The live site changed since this checkout last published (${live.currentVersionId}, source ${live.currentVersionSource}). Reconcile before updating.`
    );
  }
  console.log(`Updating ${config.slug}: ${files.size} production files (${totalKb} KB).`);
  staged = await request(api, 'PUT', { files: manifest, baseVersionId: live.currentVersionId });
  if (staged.slug !== config.slug) {
    throw new Error('Unexpected publish slug.');
  }
} else {
  console.log(`Creating new here.now site: ${files.size} production files (${totalKb} KB).`);
  staged = await request('https://here.now/api/v1/publish', 'POST', { files: manifest });
  if (!staged.slug || !/^[a-z0-9-]+$/.test(staged.slug)) {
    throw new Error('Unexpected slug returned when creating here.now site.');
  }
}

const targets = staged.upload.uploads;
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(4, targets.length) }, async () => {
    while (next < targets.length) {
      const target = targets[next++];
      const bytes = files.get(target.path);
      const url = new URL(target.url);
      if (
        !bytes ||
        url.protocol !== 'https:' ||
        !url.hostname.endsWith('.r2.cloudflarestorage.com')
      ) {
        throw new Error(`Unexpected upload target for ${target.path}.`);
      }
      let uploaded = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await fetch(url, {
            method: 'PUT',
            headers: target.headers,
            body: bytes,
            redirect: 'error',
            signal: AbortSignal.timeout(60000),
          });
          if (response.ok) {
            uploaded = true;
            break;
          }
        } catch {
          /* Retry idempotent file upload without logging signed URLs. */
        }
      }
      if (!uploaded) {
        throw new Error(`File upload failed: ${target.path}. Live content has not been finalized.`);
      }
    }
  })
);

const finalized = await request(staged.upload.finalizeUrl, 'POST', {
  versionId: staged.upload.versionId,
});

if (!finalized.success || finalized.slug !== staged.slug) {
  throw new Error('here.now did not confirm publication.');
}

const siteUrl = finalized.siteUrl ?? staged.siteUrl ?? `https://${staged.slug}.here.now/`;
const versionId = finalized.currentVersionId ?? staged.upload.versionId;

// Persist here-now.json on initial creation (matching sibling repos)
if (!config?.slug) {
  const newConfig = {
    slug: staged.slug,
    siteUrl,
    outputDirectory: 'dist',
  };
  await writeFile(configPath, JSON.stringify(newConfig, null, 2) + '\n');
}

cache.publishes ??= {};
cache.publishes[staged.slug] = {
  siteUrl,
  versionId,
  publishedAt: new Date().toISOString(),
};
await mkdir(dirname(cachePath), { recursive: true });
await writeFile(cachePath, JSON.stringify(cache, null, 2) + '\n');

console.log(siteUrl);
console.log(
  `publish_result.auth_mode=${
    finalized.publishStatus?.requestAuth === 'api_key'
      ? 'authenticated'
      : finalized.publishStatus?.requestAuth ?? 'unknown'
  }`
);
console.log(`publish_result.persistence=${finalized.publishStatus?.persistence ?? 'unknown'}`);
console.log(`publish_result.state=${finalized.publishStatus?.state ?? 'unknown'}`);
console.log(`publish_result.version=${versionId}`);
if (finalized.warnings?.length) {
  console.log('Publish warnings:', JSON.stringify(finalized.warnings));
}
