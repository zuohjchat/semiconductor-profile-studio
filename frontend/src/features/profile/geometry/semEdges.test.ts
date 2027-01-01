import { expect, it } from 'vitest'
import a from '../../../../../examples/sem/a.png?inline'
import b from '../../../../../examples/sem/b.png?inline'
import truth from '../../../../../examples/sem/truth.json'
import { fit, pixels, simplify, trace, type Sample } from './semEdges'

// Fixture-specific reader for the single-IDAT, zero-filter grayscale generator.
async function sample(url: string, fixture: typeof truth.a): Promise<Sample> {
  const b64 = url.slice(url.indexOf(',') + 1)
  const raw = atob(b64)
  const png = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) png[i] = raw.charCodeAt(i)
  const size = new DataView(png.buffer).getUint32(33)
  const data = new Blob([png.slice(41, 41 + size)]).stream().pipeThrough(new DecompressionStream('deflate'))
  const rows = new Uint8Array(await new Response(data).arrayBuffer())
  const { width, height } = fixture
  expect(rows.length).toBe((width + 1) * height)
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    rgba.fill(rows[1 + i + Math.floor(i / width)], i * 4, i * 4 + 3)
    rgba[i * 4 + 3] = 255
  }
  return pixels(rgba, width, height)
}

it('追蹤底圖邊界、分離原始取樣與輪廓簡化，遮蔽或擬合不足時拒算', async () => {
  const first = await sample(a, truth.a)
  const second = await sample(b, truth.b)

  const points = trace(first, [{ x: 177, y: 120 }, { x: 193, y: 195 }], true)
  const original = structuredClone(points)
  const vector = simplify(points, 0.5)
  expect(vector).toHaveLength(2)
  expect(points).toEqual(original)
  expect(Math.abs(fit(points, false))).toBeCloseTo(90)
  expect(() => fit(points, true)).toThrow()
  expect(() => fit(vector, false)).toThrow()
  expect(() => fit(vector, true)).toThrow()

  // Occluded region must throw instead of bridging
  const occluded: Sample = (x, y) => x > 340 && x < 390 && y > 400 && y < 440 ? 110 : second(x, y)
  expect(() => trace(occluded, [{ x: 358, y: 360 }, { x: 378, y: 440 }], true)).toThrow()

  // Colored or transparent pixels rejected
  const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0])
  expect(pixels(rgba, 2, 1)(0, 0)).toBeNaN()
  expect(pixels(rgba, 2, 1)(1, 0)).toBeNaN()

  // Arc radius fit and outlier rejection
  const arc = Array.from({ length: 33 }, (_, i) => ({
    x: 30 + 20 * Math.cos(i * Math.PI / 64),
    y: 80 + 20 * Math.sin(i * Math.PI / 64),
  }))
  expect(fit(arc, true)).toBeCloseTo(20)
  expect(() => fit(arc, false)).toThrow()
  expect(() => fit([...arc.slice(0, -1), { x: 0, y: 0 }], true)).toThrow()
})
