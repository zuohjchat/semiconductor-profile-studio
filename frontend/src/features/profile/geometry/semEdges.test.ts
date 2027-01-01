import { expect, it } from 'vitest'
import a from '../../../../../examples/sem/a.png?inline'
import b from '../../../../../examples/sem/b.png?inline'
import truth from '../../../../../examples/sem/truth.json'
import { calibrate, distance, reading, recipe, type Line, type Pair } from '../document/sem'
import { createTemplateDocument } from '../document/templates'
import { fit, locate, pixels, search, simplify, trace, type Sample } from './semEdges'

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

const anchors = (fixture: typeof truth.a): Pair => {
  const [[x,y],[x2,y2]] = fixture.anchors
  return [{x,y}, {x:x2,y:y2}]
}

it('雙圖五線，倍率、位置與局部結構各自改變', async () => {
  const first = await sample(a, truth.a)
  const second = await sample(b, truth.b)
  const lines: Line[] = truth.a.lines.map(([label,kind,x,y,u,v]) => {
    const pair: Pair = [{x:+x,y:+y},{x:+u,y:+v}]
    const draft = search(first, pair, 6, String(label), String(kind))
    expect(draft.selected).toBe(true)
    expect(distance(draft.a,draft.b)).toBeCloseTo(distance(...pair), 4)
    return { ...draft, id:String(label), imageId:'a', method:'snap', unit:'nm' }
  })
  const bm = recipe('five',lines,anchors(truth.a),6)
  const board = createTemplateDocument('blank').artboards[0]
  board.scaleMode = 'calibrated'
  const { width, height } = truth.b
  board.referenceImage = {
    imageId:'b', dataUrl:b, pixelWidth:width, pixelHeight:height, x:50, y:70,
    w:width/2, h:height/2, opacity:1, visible:true, locked:false, rotation:30,
  }
  board.calibration = calibrate(board.referenceImage, anchors(truth.b), 1000, 'nm', 'b1')
  const endpointErrors: number[] = []
  const start = performance.now()
  const repeat = () => locate(second,bm,anchors(truth.b))
  for (let i=0;i<1000;i++) repeat()
  const ms = (performance.now()-start)/1000
  const errors = repeat().map((d,i) => {
    expect(d.selected,d.label + d.warning).toBe(true)
    const [label,,x,y,u,v] = truth.b.lines[i]
    expect(d.label).toBe(label)
    endpointErrors.push(distance(d.a,{x:+x,y:+y}),distance(d.b,{x:+u,y:+v}))
    const expected = Math.hypot(+u-+x,+v-+y)
    const value = reading(board,{...lines[i],a:d.a,b:d.b,imageId:'b',revision:'b1'})
    expect(value).toBeCloseTo(expected*1000/truth.b.pxPerUm,5)
    return Math.abs(distance(d.a,d.b)-expected)
  })
  console.info('B absolute errors (px)', errors, 'mean ms per 5-line search', ms)
  console.info('Max B endpoint distance (px)',Math.max(...endpointErrors))
  expect(Math.max(...endpointErrors)).toBeLessThan(1)
  expect(Math.max(...errors)).toBeLessThan(.01)
})

it('輕度模糊和固定雜訊仍可量測，模糊過重、遮蔽、多解與燒入線需人工核對', async () => {
  const original = await sample(a, truth.a)
  const pair: Pair = [{x:183,y:160},{x:387,y:160}]
  const run = (s:Sample) => search(s,pair,6,'W1','Top CD')
  const mild = run((x,y) => (original(x-1,y)+2*original(x,y)+original(x+1,y))/4 +
    ((x*37 + y*43)%9)-4 + (x>385 ? 4 : 0))
  expect(mild.selected).toBe(true)
  const error = Math.abs(distance(mild.a,mild.b)-200)
  console.info('Blur + noise W1 absolute error (px)', error)
  expect(error).toBeLessThan(.5)
  const failures: Record<string,Sample> = {
    weak: (x,y) => original(x,y)*.1,
    blurred: (x,y) => Array.from({length:41},(_,i)=>original(x+i-20,y)).reduce((s,v)=>s+v,0)/41,
    missing: (x,y) => x<225 ? 110 : original(x,y),
    occluded: (x,y) => y>=160 && x<225 ? 110 : original(x,y),
    repeated: (x,y) => x>=180 && x<=181 ? 230 : original(x,y),
    markup: (x,y) => x===185 ? 255 : original(x,y),
    outside: (x,y) => x<180 ? NaN : original(x,y),
  }
  for (const [name,source] of Object.entries(failures)) {
    const rejected = run(source)
    expect(rejected.selected,name).toBe(false)
    expect(rejected.warning,name).toBeTruthy()
  }
  const rgba = new Uint8ClampedArray([255,0,0,255, 0,0,0,0])
  expect(pixels(rgba,2,1)(0,0)).toBeNaN()
  expect(pixels(rgba,2,1)(1,0)).toBeNaN()
})

it('單側遮擋只退回一項，原始取樣與輪廓簡化分離，擬合不足拒算', async () => {
  const first = await sample(a,truth.a)
  const second = await sample(b,truth.b)
  const lines: Line[] = truth.a.lines.map(([label,kind,x,y,u,v]) => ({
    id:String(label), imageId:'a', label:String(label), kind:String(kind),
    a:{x:+x,y:+y}, b:{x:+u,y:+v}, method:'manual', unit:'nm',
  }))
  const bm = recipe('five',lines,anchors(truth.a),6)
  const occluded: Sample = (x,y) => x>340 && x<390 && y>400 && y<440 ? 110 : second(x,y)
  const pending = locate(occluded,bm,anchors(truth.b)).filter(d=>!d.selected)
  expect(pending.map(d=>d.label)).toEqual(['W2'])
  const points=trace(first,[{x:177,y:120},{x:193,y:195}],true)
  const original=structuredClone(points)
  const vector=simplify(points,.5)
  expect(vector).toHaveLength(2)
  expect(points).toEqual(original)
  expect(Math.abs(fit(points,false))).toBeCloseTo(90)
  expect(()=>fit(points,true)).toThrow()
  expect(()=>fit(vector,false)).toThrow()
  expect(()=>fit(vector,true)).toThrow()
  expect(()=>trace(occluded,[{x:358,y:360},{x:378,y:440}],true)).toThrow()
  const arc=Array.from({length:33},(_,i)=>({
    x:30+20*Math.cos(i*Math.PI/64),y:80+20*Math.sin(i*Math.PI/64),
  }))
  expect(fit(arc,true)).toBeCloseTo(20)
  expect(()=>fit(arc,false)).toThrow()
  expect(()=>fit([...arc.slice(0,-1),{x:0,y:0}],true)).toThrow()
})
