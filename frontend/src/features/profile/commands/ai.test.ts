import { describe, expect, it } from 'vitest'
import { createTemplateDocument } from '../document/templates'
import type { TrenchNode } from '../document/types'
import { replay, resolveEnabled } from '../state/aiReplay'
import { compileAi } from './ai'
import { ProfileCommandBus } from './bus'
import type { SemanticCommand } from './types'

const seed = 'studio-1'
const ai = { provenance: 'ai_candidate' as const, seed }
const board = 'ab_baseline'
const ids = ['sg_t1', 'sg_t2', 'sg_t3']

describe('Studio AI 3.1', () => {
  it('手動插入的範本可微調，AI 插入已確認的結構仍保留保護', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('blank'))
    const node = createTemplateDocument('dtmos').nodes.gate_tr
    const insert: SemanticCommand = { type:'module.insert', moduleId:'m', moduleName:'Gate', versionNum:3, mode:'pinned', nodes:[node] }
    const first = bus.dispatch(insert)
    if (!first.ok) throw new Error(first.reason)
    const left = first.createdIds![0]
    expect(bus.dispatch({type:'node.update',id:left,patch:{x:50}},ai).ok).toBe(true)
    node.provenance = {source:'approved'}
    const second = bus.dispatch(insert,ai)
    if (!second.ok) throw new Error(second.reason)
    const right = second.createdIds![0]
    expect(bus.dispatch({type:'node.update',id:right,patch:{x:50}},ai).ok).toBe(false)
  })
  it('超限圓角及下游項目不可採用，獨立標註仍可移動', () => {
    const doc = createTemplateDocument('dtmos')
    const id = 'gate_tr'
    const mark = Object.values(doc.nodes).find(n => n.type === 'callout')!
    let reason = ''
    const groups = compileAi(doc,board,[id,mark.id],[
      {id,field:'radius',value:1000,unit:'px'},
      {id,field:'x',value:80,unit:'px',dependsOn:['g1']},
      {id:mark.id,field:'tx',value:400,unit:'px'},
    ],undefined,msg => { reason = msg })
    expect(reason).toContain('上限')
    expect(reason).toContain('缺少前置項')
    expect(groups.map(g => g.id)).toEqual(['g3'])
    const result = replay(doc,groups,['g3'],seed)
    expect(result.document.nodes[mark.id]).toMatchObject({tx:400})
    expect(result.document.nodes[id]).toEqual(doc.nodes[id])
  })
  it('三槽依原深度增 20%，保留共用氧化層。與手動命令同結果，一次復原及重做', () => {
    const doc = createTemplateDocument('splitgate')
    doc.sharedSpecs = { ox: { id:'ox', name:'氧化層', unit:'nm', nominal:50 } }
    ids.forEach((id,i) => {
      const n = doc.nodes[id] as TrenchNode
      n.h = 100 + i * 50
      n.specs = { oxideThick:{ nominal:50, unit:'nm', sharedVarId:'ox', provenance:{source:'enterprise_spec', lockedByUser:true} } }
    })
    const groups = compileAi(doc, board, ids, ids.map(id => ({ id, field:'h', mode:'percent', value:20 })))
    const manual = new ProfileCommandBus(doc)
    const candidate = new ProfileCommandBus(doc)
    expect(candidate.dispatchBatch(groups.flatMap(g => g.commands), ai).ok).toBe(true)
    for (const [i,id] of ids.entries()) {
      const h = 120 + 60 * i
      expect(manual.dispatch({type:'node.update',id,patch:{h}}).ok).toBe(true)
      const actual = candidate.getDocument().nodes[id] as TrenchNode
      expect(actual.h).toBe(h)
      expect(actual.specs).toEqual(doc.nodes[id].specs)
      expect({ ...actual, provenance:null }).toEqual({ ...manual.getDocument().nodes[id], provenance:null })
    }
    const saved = candidate.getDocument()
    expect(candidate.undo()).toBe(true)
    expect(candidate.getDocument()).toEqual(doc)
    expect(candidate.redo()).toBe(true)
    expect(candidate.getDocument()).toEqual(saved)
    expect(() => compileAi(doc, board, ids,[{ id:ids[1], field:'oxideThick', value:2, unit:'px' }])).toThrow('共用')
  })

  it('取消父項後排除依附，只保留指定實例。固定版重播保持 ID，拒絕碰撞', () => {
    const doc = createTemplateDocument('blank')
    const source = createTemplateDocument('dtmos').nodes.gate_tr
    const insert: SemanticCommand = { type:'module.insert', moduleId:'m', moduleName:'Gate', versionNum:3, mode:'pinned', nodes:[source] }
    const groups = compileAi(doc,board,[],[{ id:'@new',field:'module',value:'m' }],insert)
    const first = replay(doc,groups,['g1'],seed)
    const left = first.result.createdIds![0]
    expect(replay(doc,groups,['g1'],seed).result.createdIds).toEqual([left])
    expect(() => replay(first.document,groups,['g1'],seed)).toThrow()
    const second = replay(first.document,groups,['g1'],'studio-2')
    const id = second.result.createdIds![0]
    const base = second.document
    const edit = compileAi(base,board,[id],[
      { id, field:'x', mode:'add', value:12, unit:'px' },
      { id, field:'radius', value:5, unit:'px', dependsOn:['g1'] },
      { id, field:'fillMat', value:'metal' },
    ])
    const part = replay(base,edit,['g2','g3'],seed)
    expect(part.enabled).toEqual(['g3'])
    expect(part.document.nodes[left]).toEqual(base.nodes[left])
    expect(part.document.nodes[id]).toMatchObject({ x:298, radius:10, fillMat:'metal', moduleRef:{ overrides:{fillMat:'metal'} } })
    expect(source).toMatchObject({ fillMat:'poly_n' })
    expect(replay(base,edit,['g1','g2','g3'],seed).document.nodes[id]).toMatchObject({x:310,radius:5})
    expect(resolveEnabled(edit, ['g2'])).toEqual([])
    expect(resolveEnabled(edit, ['g1'])).toEqual(['g1'])
  })

  it('未校正畫板的新稿保留規格，已有圖形要求換算需先校正', () => {
    const base = createTemplateDocument('blank')
    const op = { id:'@new',field:'trench',value:2,unit:'um' }
    expect(() => compileAi(base,board,[],[op])).toThrow('寬度')
    const groups = compileAi(base,board,[],[{ ...op, width:0.5 }])
    const draft = replay(base,groups,['g1'],seed)
    const id = draft.result.createdIds![0]
    expect(draft.document.nodes[id]).toMatchObject({ type:'trench',specs:{ width:{ nominal:0.5 }, depth:{ nominal:2 } } })
    const change = [{ id,field:'radius',value:50,unit:'nm' }]
    expect(() => compileAi(draft.document,board,[id],change)).toThrow('校正')
    Object.assign(draft.document.artboards[0],{ scaleMode:'calibrated', calibration:{pxPerUm:100,unit:'nm'} })
    const edit = compileAi(draft.document,board,[id],change)
    expect(edit[0].commands[0]).toMatchObject({ patch:{radius:5} })
  })

  it('畫板呈現獨立。拒絕其他畫板、非法 patch、封口、依附與鎖定', () => {
    const doc = createTemplateDocument('dtmos')
    doc.artboards.push({...doc.artboards[0], id:'other',nodeIds:[]})
    const groups = compileAi(doc,board,[],[{id:'@board',field:'fontSize',value:14}])
    const result = replay(doc,groups,['g1'],seed)
    expect(result.document.artboards[0].styleOverrides).toEqual({fontSize:14})
    expect(result.document.artboards[1]).toEqual(doc.artboards[1])
    const id = 'gate_tr'
    const op = {id,field:'x',unit:'px',value:42}
    expect(() => compileAi(doc,'other',[id],[op])).toThrow()
    expect(() => compileAi(doc,board,['src_tr_r'],[op])).toThrow()
    expect(() => compileAi(doc,board,[id],[{...op,patch:{locked:false}}])).toThrow()
    expect(() => compileAi(doc,board,[id],[{...op,field:'oxideThick',value:90}])).toThrow()
    expect(() => compileAi(doc,board,[id],[{...op,dependsOn:['g1']}])).toThrow()
    for (const patch of [{locked:false},{id:'fake'},{specs:{}},{h:Infinity},{fillMat:'unknown'},{w:-1}]) {
      expect(new ProfileCommandBus(doc).dispatch({type:'node.update',id,patch},ai).ok).toBe(false)
    }
    doc.bindings.push({id:'b',sourceId:id,targetId:'src_tr_r'})
    expect(() => compileAi(doc,board,[id],[op])).toThrow('依附')
    doc.nodes[id].locked = true
    expect(() => compileAi(doc,board,[id],[op])).toThrow('鎖定')
  })
})
