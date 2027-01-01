import type { Artboard, ProfileDocument } from '../document/types'
import { calibrate, distance, inside, reading, transform } from '../document/sem'
import { deepClone, getActiveArtboard, nextUid } from './operations'
import type { CommandResult, SemanticCommand } from './types'

export function cloneLines(src:Artboard, ids:Map<string,string>) {
  return src.semLines?.map(line => {
    const copy = deepClone(line)
    copy.id = nextUid('sem')
    if (copy.spec) {
      const node = ids.get(copy.spec.node)
      if (node) copy.spec.node = node
      else delete copy.spec
    }
    return copy
  })
}

const invalid = (reason:string):CommandResult => ({ok:false, code:'INVALID_NUMERIC', reason})

function rescale(ab:Artboard, cmd:Extract<SemanticCommand,{type:'artboard.calibrate_scale'}>) {
  const old = ab.calibration, r = ab.referenceImage
  if (cmd.points && r) {
    const c = calibrate(r,deepClone(cmd.points),Number(cmd.length),cmd.unit,crypto.randomUUID())
    if (!c) return invalid('請核對影像等比、兩個圖內端點與正數長度')
    ab.calibration = c
    ab.scaleMode = cmd.scaleMode
    for (const line of ab.semLines ?? []) {
      if (line.imageId !== r.imageId) continue
      if (old) (line.history ??= []).push({calibration:deepClone(old),value:line.value})
      line.revision = c.revision
      line.value = reading(ab,line)
    }
  } else {
    if (r?.imageId || !Number.isFinite(cmd.pxPerUm) || cmd.pxPerUm <= 0) return invalid('請使用兩點比例校正')
    ab.calibration = {pxPerUm:cmd.pxPerUm, unit:cmd.unit}
    ab.scaleMode = cmd.scaleMode
  }
}

export function applyReference(doc:ProfileDocument, cmd:SemanticCommand):CommandResult | undefined {
  const ab = getActiveArtboard(doc,'artboardId' in cmd ? cmd.artboardId : undefined)
  const r = ab.referenceImage
  if (cmd.type === 'artboard.set_reference') {
    ab.referenceImage = cmd.reference ? deepClone(cmd.reference) : null
    if (ab.referenceImage?.pixelWidth && ab.referenceImage.pixelHeight) ab.referenceImage.imageId = crypto.randomUUID()
    delete ab.calibration
    if (ab.scaleMode === 'calibrated') ab.scaleMode = 'schematic'
  } else if (cmd.type === 'artboard.update_reference') {
    if (!r || Object.keys(cmd.patch).some(k => !['x','y','w','h','rotation','visible','locked','opacity','distorted'].includes(k))) {
      return invalid('請重新載入底圖')
    }
    const updated = {...r,...cmd.patch}
    if (![updated.x,updated.y,updated.w,updated.h,updated.rotation].every(Number.isFinite) ||
        updated.w <= 0 || updated.h <= 0) return invalid('無效底圖位置或尺寸')
    ab.referenceImage = updated
    if (ab.calibration?.sourcePxPerUm) {
      const t = transform(updated)
      ab.calibration.pxPerUm = ab.calibration.sourcePxPerUm*t.scale
      if (!t.reliable) ab.scaleMode = 'schematic'
    }
  } else if (cmd.type === 'artboard.calibrate_scale') {
    const err = rescale(ab,cmd)
    if (err) return err
  } else if (cmd.type === 'sem.accept') {
    if (!r?.imageId || !cmd.lines.length) return invalid('找不到量測來源')
    for (const l of cmd.lines) {
      if (l.imageId !== r.imageId || l.revision !== ab.calibration?.revision ||
          !inside(r,l.a) || !inside(r,l.b) || !distance(l.a,l.b) || !l.label.trim() ||
          ab.semLines?.some(p => p.id === l.id)) return invalid('端點、影像或校正已變更，請重新確認')
      const line = deepClone(l)
      line.value = reading(ab,line)
      ;(ab.semLines ??= []).push(line)
    }
  } else if (cmd.type === 'sem.benchmark') {
    if (!cmd.benchmark.name.trim() || !cmd.benchmark.items.length) return invalid('請命名並先採用量測線')
    ab.benchmark = deepClone(cmd.benchmark)
  } else return
  return {ok:true,affectedIds:[ab.id]}
}
