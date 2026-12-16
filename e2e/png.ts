import { crc32, deflateSync } from 'node:zlib'

// Real pictures for the specs, made here so no image file is checked in and
// no dependency is added: an RGB PNG from a pixel function.

type Pixel = (x: number, y: number) => readonly [number, number, number]

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

export function png(width: number, height: number, pixel: Pixel): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bits per channel
  header[9] = 2 // RGB
  const rows = Buffer.alloc((width * 3 + 1) * height)
  let at = 0
  for (let y = 0; y < height; y++) {
    rows[at++] = 0 // no filter
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y)
      rows[at++] = r
      rows[at++] = g
      rows[at++] = b
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/**
 * A figure standing in a landscape, waist up, off centre: like the Director's
 * photo, a face that is small in a circle until it's cropped.
 */
export function figure(width: number, height: number): Buffer {
  const headX = width * 0.62
  const headY = height * 0.34
  const head = height * 0.1
  return png(width, height, (x, y) => {
    const dx = x - headX
    const dy = y - headY
    if (dx * dx + dy * dy < head * head) return [224, 172, 132]
    const shoulders = (dx / (head * 2.4)) ** 2 + ((y - height * 0.78) / (height * 0.36)) ** 2
    if (shoulders < 1) return [40, 70, 140]
    const t = y / height
    if (t > 0.72) return [96 - t * 40, 132 - t * 40, 72]
    return [140 + t * 80, 180 + t * 50, 235]
  })
}

/** Grain the PNG encoder can't squeeze: a crop of it is a smaller file. */
export function noise(width: number, height: number, seed = 7): Buffer {
  let state = seed
  const next = () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff
    return state & 0xff
  }
  return png(width, height, (x, y) => [next(), (x * 255) / width, (y * 255) / height])
}
