#!/usr/bin/env node
// Release asset selection must never cross CPU architectures.
import assert from 'node:assert/strict'
import test from 'node:test'
import { pickReleaseAsset } from '../src/desktop/out/main/arcode-update-core.js'

const asset = (name) => ({
  name,
  browser_download_url: `https://github.com/e2sy/arcode-opensource/releases/download/v1/${name}`,
  size: 100,
})
const linux = (assets, arch) => pickReleaseAsset(assets, { platform: 'linux', arch })
const x64 = asset('arcode-opensource-2027.2.28.6-linux-x64.tar.gz')
const arm64 = asset('arcode-opensource-2027.2.28.6-linux-arm64.tar.gz')

for (const assets of [[x64, arm64], [arm64, x64]]) {
  test(`Linux selects the matching architecture with ${assets[0].name} first`, () => {
    assert.equal(linux(assets, 'x64')?.name, x64.name)
    assert.equal(linux(assets, 'arm64')?.name, arm64.name)
  })
}

test('ARM64 does not fall back to an x64-only release', () => {
  assert.equal(linux([x64], 'arm64'), null)
})

test('x64 does not fall back to an ARM64-only release', () => {
  assert.equal(linux([arm64], 'x64'), null)
})

for (const arch of ['ia32', 'arm', 'riscv64']) {
  test(`unsupported Linux architecture ${arch} has no installer`, () => {
    assert.equal(linux([x64, arm64], arch), null)
  })
}

test('Linux accepts amd64 and aarch64 release filename aliases', () => {
  const amd64 = asset('arcode-opensource-2027.2.28.6-linux-amd64.tar.gz')
  const aarch64 = asset('arcode-opensource-2027.2.28.6-linux-aarch64.tar.gz')
  assert.equal(linux([aarch64, amd64], 'x64')?.name, amd64.name)
  assert.equal(linux([amd64, aarch64], 'arm64')?.name, aarch64.name)
  assert.equal(linux([amd64], 'arm64'), null)
  assert.equal(linux([aarch64], 'x64'), null)
})

test('Linux rejects ambiguous and unsupported release filenames', () => {
  const assets = [
    'arcode-opensource-linux.tar.gz',
    'arcode-opensource-linux-armv7.tar.gz',
    'arcode-opensource-linux-x64debug.tar.gz',
    'arcode-opensource-linux-arm64debug.tar.gz',
    'arcode-opensource-linux-x64.tar.gz.sig',
  ].map(asset)
  assert.equal(linux(assets, 'x64'), null)
  assert.equal(linux(assets, 'arm64'), null)
})

test('Linux ignores other package formats and platforms', () => {
  const assets = [
    asset('arcode-opensource-linux-arm64.deb'),
    asset('arcode-opensource-linux-x64.AppImage'),
    asset('arcode-opensource-darwin-arm64.tar.gz'),
    asset('arcode-opensource-setup.exe'),
    arm64,
    x64,
  ]
  assert.equal(linux(assets, 'x64')?.name, x64.name)
  assert.equal(linux(assets, 'arm64')?.name, arm64.name)
})

test('Linux architecture matching is case insensitive', () => {
  const mixed = asset('Arcode-OpenSource-Linux-ARM64.TAR.GZ')
  assert.equal(linux([mixed], 'arm64')?.name, mixed.name)
})

test('missing Linux assets have no installer', () => {
  assert.equal(linux([], 'x64'), null)
  assert.equal(linux(null, 'arm64'), null)
})

test('Windows x64 installer selection is preserved', () => {
  const setup = asset('arcode-opensource-setup.exe')
  assert.equal(pickReleaseAsset([x64, setup], { platform: 'win32', arch: 'x64' })?.name, setup.name)
  assert.equal(pickReleaseAsset([setup], { platform: 'win32', arch: 'arm64' }), null)
})
