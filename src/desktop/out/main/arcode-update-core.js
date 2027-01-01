// Pure helpers for the GitHub auto-update path (no Electron imports, testable).

export const UPDATE_REPO = 'e2sy/arcode-opensource'
export const RELEASES_PAGE = `https://github.com/${UPDATE_REPO}/releases/latest`
export const MAX_ASSET_BYTES = 1536 * 1024 * 1024

const HEX64 = /^[0-9a-f]{64}$/i

export function normalizeSha256(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  const bare = /^sha256:/i.test(trimmed) ? trimmed.slice(7) : trimmed
  return HEX64.test(bare) ? bare.toLowerCase() : null
}

export function parseVersion(value) {
  const raw = String(value ?? '').trim().replace(/^v/i, '')
  const match = /^(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(raw)
  if (!match) return null
  return {
    nums: match[1].split('.').map((n) => parseInt(n, 10) || 0),
    pre: match[2] ? match[2].split('.') : [],
  }
}

export function compareVersions(a, b) {
  const left = parseVersion(a)
  const right = parseVersion(b)
  if (!left || !right) return String(a ?? '').localeCompare(String(b ?? ''))
  // Release tags carry the app version as their numeric core plus a channel
  // suffix (v2027.2.28.3-v2-beta); installed app.getVersion() is the plain
  // numeric version. Compare the core only so the suffix never skews order.
  const length = Math.max(left.nums.length, right.nums.length)
  for (let i = 0; i < length; i++) {
    const diff = (left.nums[i] ?? 0) - (right.nums[i] ?? 0)
    if (diff !== 0) return diff < 0 ? -1 : 1
  }
  return 0
}

export function parseSums(text) {
  const sums = new Map()
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const match = /^([0-9a-f]{64})\s+\*?(.+)$/i.exec(line)
    if (!match) continue
    const name = match[2].trim().split(/[\\/]/).pop()
    if (name) sums.set(name, match[1].toLowerCase())
  }
  return sums
}

export function pickReleaseAsset(assets, { platform = process.platform, arch = process.arch } = {}) {
  if (!Array.isArray(assets)) return null
  const candidates = assets
    .filter((a) => a && typeof a === 'object')
    .map((a) => ({
      name: typeof a.name === 'string' ? a.name : '',
      url: typeof a.browser_download_url === 'string' ? a.browser_download_url : '',
      digest: normalizeSha256(a.digest),
      size: Number.isFinite(a.size) ? a.size : 0,
    }))
    .filter((a) => a.name && a.url.startsWith('https://') && (!a.size || a.size <= MAX_ASSET_BYTES))

  if (platform === 'win32') {
    if (arch !== 'x64') return null
    return (
      candidates.find((a) => a.name.toLowerCase() === 'arcode-opensource-setup.exe') ||
      candidates.find((a) => /^arcode-opensource-setup.*\.exe$/i.test(a.name)) ||
      candidates.find((a) => /-setup\.exe$/i.test(a.name) && /win|arcode/i.test(a.name)) ||
      null
    )
  }

  if (platform === 'linux') {
    // The release packager names archives ...-linux-<arch>.tar.gz. A missing
    // build must not fall back to another CPU architecture or an unlabeled one.
    const want = arch === 'arm64' ? /-linux-(?:arm64|aarch64)\.tar\.gz$/i
      : arch === 'x64' ? /-linux-(?:x64|amd64)\.tar\.gz$/i : null
    return want ? candidates.find((a) => want.test(a.name)) || null : null
  }

  return null
}

export function chooseChecksum(asset, sums) {
  const sumFromFile = asset && sums && typeof sums.get === 'function' ? normalizeSha256(sums.get(asset.name)) : null
  const digest = normalizeSha256(asset && asset.digest)
  if (sumFromFile && digest && sumFromFile !== digest) {
    return { sha256: null, error: 'release digest and SHA256SUMS.txt disagree' }
  }
  const sha256 = sumFromFile || digest
  if (!sha256) return { sha256: null, error: 'release asset has no published SHA-256' }
  return { sha256, error: null }
}

export function windowsInstallerArgs(targetDir, canWrite) {
  const args = ['/SILENT', '/SUPPRESSMSGBOXES', '/CLOSEAPPLICATIONS', '/FORCECLOSEAPPLICATIONS', '/NORESTARTAPPLICATIONS', '/NORESTART']
  if (targetDir && canWrite) args.push(`/DIR=${targetDir}`)
  return args
}

export function assetFileName(url, fallback) {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:') return null
    const name = decodeURIComponent(parsed.pathname.split('/').pop() || '')
    if (!name || name === '.' || name === '..' || /[\\/\0]/.test(name)) return null
    return name
  } catch {
    return typeof fallback === 'string' && fallback ? fallback.split(/[\\/]/).pop() : null
  }
}

