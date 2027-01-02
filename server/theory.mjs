import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { scrubbedEnv } from './env.mjs'

function readBmp(bytes) {
  if (bytes.length < 54 || bytes.toString('ascii', 0, 2) !== 'BM') return null
  const offset = bytes.readUInt32LE(10)
  const width = bytes.readInt32LE(18)
  const rawHeight = bytes.readInt32LE(22)
  const bits = bytes.readUInt16LE(28)
  const height = Math.abs(rawHeight)
  if (width <= 0 || height <= 0 || width * height > 4_000_000) return null
  if (bits !== 24 && bits !== 32) return null
  const stride = Math.ceil((width * bits) / 32) * 4
  const image = new Uint8Array(width * height * 3)
  const topDown = rawHeight < 0
  for (let y = 0; y < height; y += 1) {
    const srcY = topDown ? y : height - 1 - y
    const row = offset + srcY * stride
    for (let x = 0; x < width; x += 1) {
      const src = row + x * (bits / 8)
      const dest = (y * width + x) * 3
      image[dest] = bytes[src + 2]
      image[dest + 1] = bytes[src + 1]
      image[dest + 2] = bytes[src]
    }
  }
  return { width, height, image }
}

function decodeArt(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'asiiya-art-'))
  const input = join(dir, 'art')
  const output = join(dir, 'art.bmp')
  try {
    writeFileSync(input, bytes)
    const converted = spawnSync('sips', ['-s', 'format', 'bmp', input, '--out', output], {
      encoding: 'utf8',
      env: scrubbedEnv(),
      timeout: 10_000,
    })
    if (converted.status !== 0) return null
    return readBmp(readFileSync(output))
  } catch {
    return null
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function grayPatchMatrix(image, width, height) {
  const patch = 8
  const rows = Math.floor(height / patch)
  const cols = Math.floor(width / patch)
  if (rows < 1 || cols < 1) return null
  const matrix = []
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const values = []
      for (let y = 0; y < patch; y += 1) {
        for (let x = 0; x < patch; x += 1) {
          const i = ((row * patch + y) * width + (col * patch + x)) * 3
          values.push((image[i] + image[i + 1] + image[i + 2]) / (3 * 255))
        }
      }
      matrix.push(values)
    }
  }
  return matrix
}

function center(matrix) {
  const dims = matrix[0].length
  const mean = Array.from({ length: dims }, () => 0)
  for (const row of matrix) {
    for (let i = 0; i < dims; i += 1) mean[i] += row[i]
  }
  for (let i = 0; i < dims; i += 1) mean[i] /= matrix.length
  return matrix.map((row) => row.map((value, i) => value - mean[i]))
}

function covariance(matrix) {
  const dims = matrix[0].length
  const cov = Array.from({ length: dims }, () => Array.from({ length: dims }, () => 0))
  for (const row of matrix) {
    for (let i = 0; i < dims; i += 1) {
      for (let j = i; j < dims; j += 1) cov[i][j] += row[i] * row[j]
    }
  }
  for (let i = 0; i < dims; i += 1) {
    for (let j = i; j < dims; j += 1) {
      cov[i][j] /= matrix.length
      cov[j][i] = cov[i][j]
    }
  }
  return cov
}

function jacobiEigen(cov) {
  const n = cov.length
  const a = cov.map((row) => row.slice())
  const v = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)))
  for (let iter = 0; iter < 40; iter += 1) {
    let p = 0
    let q = 1
    let max = Math.abs(a[0][1] || 0)
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const value = Math.abs(a[i][j])
        if (value > max) {
          max = value
          p = i
          q = j
        }
      }
    }
    if (max < 1e-12) break
    const theta = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p])
    const c = Math.cos(theta)
    const s = Math.sin(theta)
    for (let i = 0; i < n; i += 1) {
      const aip = a[i][p]
      const aiq = a[i][q]
      a[i][p] = c * aip - s * aiq
      a[i][q] = s * aip + c * aiq
    }
    for (let i = 0; i < n; i += 1) {
      const api = a[p][i]
      const aqi = a[q][i]
      a[p][i] = c * api - s * aqi
      a[q][i] = s * api + c * aqi
    }
    for (let i = 0; i < n; i += 1) {
      const vip = v[i][p]
      const viq = v[i][q]
      v[i][p] = c * vip - s * viq
      v[i][q] = s * vip + c * viq
    }
  }
  const values = a.map((row, i) => ({ value: Math.max(0, row[i]), index: i }))
  values.sort((left, right) => right.value - left.value)
  return {
    values: values.map((item) => item.value),
    vectors: values.map((item) => v.map((row) => row[item.index])),
  }
}

function reconstructMse(matrix, vectors, rank) {
  let sum = 0
  let count = 0
  for (const row of matrix) {
    const coeffs = vectors.slice(0, rank).map((vector) => row.reduce((total, value, i) => total + value * vector[i], 0))
    for (let i = 0; i < row.length; i += 1) {
      let recon = 0
      for (let k = 0; k < rank; k += 1) recon += coeffs[k] * vectors[k][i]
      const diff = row[i] - recon
      sum += diff * diff
      count += 1
    }
  }
  return sum / Math.max(count, 1)
}

function seeded(seed) {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return (state / 0x100000000) * 2 - 1
  }
}

function randomVectors(dims, rank) {
  const rand = seeded(0)
  const vectors = []
  for (let k = 0; k < rank; k += 1) {
    const vector = Array.from({ length: dims }, () => rand())
    for (const prev of vectors) {
      const dot = vector.reduce((sum, value, i) => sum + value * prev[i], 0)
      for (let i = 0; i < dims; i += 1) vector[i] -= dot * prev[i]
    }
    const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1
    vectors.push(vector.map((value) => value / norm))
  }
  return vectors
}

export function imageTheory(bytes) {
  const decoded = decodeArt(bytes)
  if (!decoded) return null
  const matrix = grayPatchMatrix(decoded.image, decoded.width, decoded.height)
  if (!matrix) return null
  const centered = center(matrix)
  const eigen = jacobiEigen(covariance(centered))
  const rank = Math.min(8, eigen.vectors.length)
  const eigenMse = reconstructMse(centered, eigen.vectors, rank)
  const randomMse = reconstructMse(centered, randomVectors(centered[0].length, rank), rank)
  const total = eigen.values.reduce((sum, value) => sum + value, 0)
  const energy = eigen.values.slice(0, rank).reduce((sum, value) => sum + value, 0) / Math.max(total, 1e-12)
  let mae = 0
  for (const value of decoded.image) {
    const restored = value
    mae += Math.abs(value - restored)
  }
  mae /= decoded.image.length
  return {
    mae,
    exact: mae === 0,
    eigenMse: Math.round(eigenMse * 1e6) / 1e6,
    randomMse: Math.round(randomMse * 1e6) / 1e6,
    energy: Math.round(energy * 1e4) / 1e4,
  }
}
