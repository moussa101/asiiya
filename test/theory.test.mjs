import { test } from 'node:test'
import assert from 'node:assert/strict'
import { imageTheory } from '../server/theory.mjs'

function bmp16() {
  const width = 16
  const height = 16
  const stride = 48
  const pixels = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * stride + x * 3
      pixels[i] = (x * 12) % 256
      pixels[i + 1] = (y * 10) % 256
      pixels[i + 2] = 80
    }
  }
  const header = Buffer.alloc(54)
  header.write('BM', 0)
  header.writeUInt32LE(54 + pixels.length, 2)
  header.writeUInt32LE(54, 10)
  header.writeUInt32LE(40, 14)
  header.writeInt32LE(width, 18)
  header.writeInt32LE(height, 22)
  header.writeUInt16LE(1, 26)
  header.writeUInt16LE(24, 28)
  header.writeUInt32LE(pixels.length, 34)
  return Buffer.concat([header, pixels])
}

test('Asiiya reads playlist art without an outside parser', () => {
  const result = imageTheory(bmp16())
  assert.equal(result !== null, true)
  assert.equal(typeof result.eigenMse, 'number')
  assert.equal(typeof result.randomMse, 'number')
  assert.equal(result.energy > 0, true)
})
