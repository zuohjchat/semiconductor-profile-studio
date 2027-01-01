import type { Point2D as P } from './types'
import { distance, frame, type Benchmark, type Pair } from '../document/sem'

export type Sample = (x:number,y:number) => number
export interface Draft {
  a:P
  b:P
  label:string
  kind:string
  warning?:string
  selected:boolean
  manual:boolean
}

export function pixels(data:Uint8ClampedArray,width:number,height:number):Sample {
  return (x,y) => {
    if (x<0 || y<0 || x>=width || y>=height) return NaN
    const i = 4*(Math.floor(y)*width+Math.floor(x))
    const r=data[i], g=data[i+1], b=data[i+2]
    if (data[i+3] < 255 || Math.max(r,g,b)-Math.min(r,g,b)>32) return NaN
    return .299*r+.587*g+.114*b
  }
}

function along(p:P,u:P,t:number,v=0) {
  return {x:p.x+u.x*t-u.y*v, y:p.y+u.y*t+u.x*v}
}

// Each lane must contain one sustained intensity transition. Opposite transitions
// in a window (including a burned-in scale bar) require manual resolution.
function lane(values:number[], radius:number) {
  const peaks:number[] = []
  for (let i=2;i<values.length-2;i++) {
    const gradient = Math.abs(values[i+2]+values[i+1]-values[i-1]-values[i-2])/2
    if (gradient >= 18) peaks.push(i)
  }
  if (!peaks.length) return
  const lo=peaks[0], hi=peaks[peaks.length-1]
  if (hi-lo>7 || peaks.some((x,i)=>i && x-peaks[i-1]>1)) return
  const contrast = values[hi+2]-values[lo-2]
  if (Math.abs(contrast)<28) return
  let sum=0, weight=0
  for (let i=lo-2;i<hi+2;i++) {
    const diff=(values[i+1]-values[i])*Math.sign(contrast)
    if (diff < -12) return
    if (diff>3) {
      sum += (i+.5-radius-2)*diff
      weight += diff
    }
  }
  if (weight && Math.abs(sum/weight)<=radius) return {offset:sum/weight,sign:Math.sign(contrast)}
}

function edge(sample:Sample,p:P,u:P,radius:number) {
  const offsets:number[]=[]
  let sign=0
  for (let j=-3;j<=3;j++) {
    const values:number[]=[]
    for (let i=-radius-2;i<=radius+2;i++) {
      const q=along(p,u,i,j)
      const v=sample(q.x,q.y)
      if (!Number.isFinite(v)) throw Error('截斷、透明或彩色標線')
      values.push(v)
    }
    const hit=lane(values,radius)
    if (!hit) continue
    if (sign && sign!==hit.sign) throw Error('邊界方向不一致')
    sign=hit.sign
    offsets.push(hit.offset)
  }
  offsets.sort((a,b)=>a-b)
  if (offsets.length<6) throw Error('弱邊、缺邊或多解')
  if (offsets[offsets.length-1]-offsets[0]>3) throw Error('斜率過大或遮蔽')
  return along(p,u,offsets[Math.floor(offsets.length/2)])
}

export function search(sample:Sample, pair:Pair, radius:number, label:string, kind:string):Draft {
  const [a,b]=pair, d=distance(a,b)
  const u={x:(b.x-a.x)/d,y:(b.y-a.y)/d}
  try {
    if (!Number.isFinite(radius) || radius<2 || radius>128 || !Number.isFinite(d) || d<3)
      throw Error('搜尋半徑須為 2–128 px，線長至少 3 px')
    const r=Math.round(radius)
    const start=edge(sample,a,u,r), end=edge(sample,b,u,r)
    if ((end.x-start.x)*u.x+(end.y-start.y)*u.y<2) throw Error('兩邊重合')
    return {a:start,b:end,label,kind,selected:true,manual:false}
  } catch(e) {
    return {a,b,label,kind,selected:false,manual:false,warning:(e as Error).message}
  }
}

export function locate(sample:Sample, bm:Benchmark, anchors:Pair) {
  const f=frame(anchors)
  return bm.items.map(i=>search(sample,[f.place(i.a),f.place(i.b)],i.radius*f.d,i.label,i.kind))
}

// Opposite ROI corners. Reject gaps instead of bridging occlusions.
export function trace(sample:Sample,[a,b]:Pair,vertical:boolean) {
  const span=vertical ? b.y-a.y : b.x-a.x
  const width=Math.abs(vertical ? b.x-a.x : b.y-a.y)
  if (width<4 || width>256 || Math.abs(span)<8) throw Error('請框選寬 4–256 px、長至少 8 px 的單一邊界')
  const n=Math.min(256,Math.floor(Math.abs(span)))
  const points:P[]=[]
  for (let i=0;i<=n;i++) {
    const p=vertical ? {x:(a.x+b.x)/2,y:a.y+span*i/n} : {x:a.x+span*i/n,y:(a.y+b.y)/2}
    points.push(edge(sample,p,vertical?{x:1,y:0}:{x:0,y:1},Math.floor(width/2)))
  }
  return points
}

export function simplify(points:P[],tol:number):P[] {
  const a=points[0], b=points[points.length-1]
  let max=tol, index=0
  points.forEach((p,i)=>{
    const delta=Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))/distance(a,b)
    if (i && i<points.length-1 && delta>max) {max=delta;index=i}
  })
  if (!index) return [a,b]
  return [...simplify(points.slice(0,index+1),tol).slice(0,-1),...simplify(points.slice(index),tol)]
}

export function fit(points:P[],circle:boolean) {
  const n=points.length
  if (n<8 || distance(points[0],points[n-1])<7) throw Error('有效取樣不足')
  const mx=points.reduce((s,p)=>s+p.x,0)/n, my=points.reduce((s,p)=>s+p.y,0)/n
  const centered=points.map(p=>({x:p.x-mx,y:p.y-my}))
  let xx=0,yy=0,xy=0,xr=0,yr=0
  for (const {x,y} of centered) {
    xx+=x*x; yy+=y*y; xy+=x*y; xr+=x*(x*x+y*y); yr+=y*(x*x+y*y)
  }
  if (!circle) {
    const angle=Math.atan2(2*xy,xx-yy)/2
    if (centered.some(p=>Math.abs(p.x*Math.sin(angle)-p.y*Math.cos(angle))>1))
      throw Error('輪廓偏離直線')
    return angle*180/Math.PI
  }
  const det=xx*yy-xy*xy
  if (!(det>1e-6)) throw Error('無法擬合圓弧')
  const center={x:(xr*yy-yr*xy)/(2*det), y:(yr*xx-xr*xy)/(2*det)}
  const radii=centered.map(p=>distance(p,center))
  const radius=radii.reduce((s,r)=>s+r,0)/n
  if (!Number.isFinite(radius) || distance(points[0],points[n-1])<radius*.75 ||
      radii.some(r=>Math.abs(r-radius)>1)) throw Error('弧長不足或殘差過大')
  return radius
}
