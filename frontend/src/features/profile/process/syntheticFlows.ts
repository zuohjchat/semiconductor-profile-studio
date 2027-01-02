import { SPROFILE_SCHEMA_VERSION, type ProfileDocument } from '../document/types'
import type { ProcessStepInstance } from './types'

/**
 * Hand-verifiable 20-step SiC Double-Trench process flow including:
 * - Cross-layer thickness stack case (S010 200 nm -> -120 nm etch -> S030 80 nm >= 60 nm -> +100 nm -> Final 180 nm >= 160 nm)
 * - Two cross-sections (A-A' Gate Trench & B-B' Termination)
 * - Carry-forward steps, delta_commands steps, independent branch, protected manual_override step, and pending step
 */
export function create20StepDemoDocument(): ProfileDocument {
  const secA = 'sec_aa'
  const secB = 'sec_bb'
  const steps: ProcessStepInstance[] = [
    {
      id: 'stp_010',
      sourceKey: 'SIC20-0010',
      stepCode: 'S010',
      name: 'Substrate & Initial Dielectric Dep',
      order: 1,
      category: 'Dep',
      keyStep: true,
      rawParams: { thickness: 200 },
      rawUnit: 'nm',
      sections: {
        [secA]: {
          sectionId: secA,
          mode: 'checkpoint',
          syncState: 'synced',
          checkpoint: {
            nodeIds: ['ly_sub', 'ly_s010_film'],
            nodes: {
              ly_sub: {
                id: 'ly_sub', type: 'layer', name: 'N+ SiC Substrate', x: 60, y: 380, w: 720, h: 100,
                mat: 'n_sub', label: 'N⁺ SiC Sub', thin: false, visible: true, locked: false,
                specs: { thickness: { nominal: 350, designValue: 350, unit: 'um', location: 'gate_center' } },
              },
              ly_s010_film: {
                id: 'ly_s010_film', type: 'layer', name: 'S010 Base Oxide', x: 60, y: 330, w: 720, h: 50,
                mat: 'oxide', label: 'Base Oxide (200 nm)', thin: false, visible: true, locked: false,
                specs: {
                  thickness: {
                    nominal: 200, min: 160, max: 220, designValue: 200, unit: 'nm',
                    location: 'gate_center', sourceRef: 'SPEC-OX-01', version: 'v1',
                  },
                },
              },
            },
            bindings: [],
          },
        },
        [secB]: {
          sectionId: secB,
          mode: 'checkpoint',
          syncState: 'synced',
          checkpoint: {
            nodeIds: ['ly_sub_b'],
            nodes: {
              ly_sub_b: {
                id: 'ly_sub_b', type: 'layer', name: 'Termination Sub', x: 60, y: 380, w: 720, h: 100,
                mat: 'n_sub', label: 'N⁺ Sub (B-B′)', thin: false, visible: true, locked: false,
              },
            },
            bindings: [],
          },
        },
      },
    },
    {
      id: 'stp_020',
      sourceKey: 'SIC20-0020',
      stepCode: 'S020',
      name: 'N- Drift EPI Growth',
      order: 2,
      category: 'EPI',
      keyStep: true,
      rawParams: { thickness: 10 },
      rawUnit: 'um',
      sections: {
        [secA]: {
          sectionId: secA,
          mode: 'delta_commands',
          syncState: 'synced',
          commands: [
            {
              type: 'node.add',
              node: {
                id: 'ly_epi', type: 'layer', name: 'N- Drift EPI', x: 60, y: 170, w: 720, h: 160,
                mat: 'n_drift', label: 'N⁻ Drift EPI', thin: false, visible: true, locked: false,
                specs: { thickness: { nominal: 10, min: 9.5, max: 10.5, designValue: 10, unit: 'um', location: 'gate_center' } },
              },
            },
          ],
        },
        [secB]: { sectionId: secB, mode: 'carry_forward', syncState: 'synced' },
      },
    },
    {
      id: 'stp_030',
      sourceKey: 'SIC20-0030',
      stepCode: 'S030',
      name: 'Dielectric Etch Back (-120 nm)',
      order: 3,
      category: 'Etch',
      keyStep: true,
      rawParams: { removal: 120 },
      rawUnit: 'nm',
      sections: {
        [secA]: {
          sectionId: secA,
          mode: 'delta_commands',
          syncState: 'synced',
          commands: [
            {
              type: 'node.update',
              id: 'ly_s010_film',
              patch: { h: 28, label: 'Remaining Oxide (post-etch)' },
            },
          ],
        },
        [secB]: { sectionId: secB, mode: 'carry_forward', syncState: 'synced' },
      },
    },
    {
      id: 'stp_040',
      sourceKey: 'SIC20-0040',
      stepCode: 'S040',
      name: 'Gate Trench Photo & RIE Etch',
      order: 4,
      category: 'Etch',
      keyStep: true,
      rawParams: { depth: 1.5, width: 0.9 },
      rawUnit: 'um',
      sections: {
        [secA]: {
          sectionId: secA,
          mode: 'delta_commands',
          syncState: 'synced',
          commands: [
            {
              type: 'node.add',
              node: {
                id: 'tr_gate', type: 'trench', name: 'Gate Trench', x: 360, y: 170, w: 110, h: 170,
                taper: 8, radius: 14, oxideThick: 0, bottomEtch: false, splitPoly: false,
                oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0,
                visible: true, locked: false,
                specs: {
                  depth: { nominal: 1.5, min: 1.4, max: 1.6, designValue: 1.5, unit: 'um', location: 'gate_center' },
                  width: { nominal: 0.9, min: 0.85, max: 0.95, designValue: 0.9, unit: 'um', location: 'gate_center' },
                },
              },
            },
          ],
        },
        [secB]: { sectionId: secB, mode: 'carry_forward', syncState: 'synced' },
      },
    },
    {
      id: 'stp_050',
      sourceKey: 'SIC20-0050',
      stepCode: 'S050',
      name: 'Gate Oxide Thermal Oxidation',
      order: 5,
      category: 'Oxide',
      keyStep: true,
      rawParams: { oxideThick: 50 },
      rawUnit: 'nm',
      sections: {
        [secA]: {
          sectionId: secA,
          mode: 'delta_commands',
          syncState: 'synced',
          commands: [
            { type: 'node.update', id: 'tr_gate', patch: { oxideThick: 12 } },
            {
              type: 'spec.set',
              nodeId: 'tr_gate',
              paramKey: 'oxideThick',
              spec: { nominal: 50, min: 45, max: 55, designValue: 50, unit: 'nm', location: 'gate_center' },
            },
          ],
        },
        [secB]: { sectionId: secB, mode: 'carry_forward', syncState: 'synced' },
      },
    },
    {
      id: 'stp_060',
      sourceKey: 'SIC20-0060',
      stepCode: 'S060',
      name: 'Poly-Si Trench Fill',
      order: 6,
      category: 'Dep',
      keyStep: true,
      sections: {
        [secA]: {
          sectionId: secA,
          mode: 'delta_commands',
          syncState: 'synced',
          commands: [{ type: 'node.update', id: 'tr_gate', patch: { fillHeightRatio: 0.92 } }],
        },
        [secB]: { sectionId: secB, mode: 'carry_forward', syncState: 'synced' },
      },
    },
    {
      id: 'stp_070',
      sourceKey: 'SIC20-0070',
      stepCode: 'S070',
      name: 'Manual CMP Profile Adjustment',
      order: 7,
      category: 'CMP',
      keyStep: true,
      sections: {
        [secA]: {
          sectionId: secA,
          mode: 'manual_override',
          syncState: 'synced',
          manualConfirmed: true,
          note: '人工調整 CMP 表面微凹輪廓，不可被上游無聲覆寫',
          checkpoint: {
            nodeIds: ['ly_sub', 'ly_s010_film', 'ly_epi', 'tr_gate'],
            nodes: {
              ly_sub: {
                id: 'ly_sub', type: 'layer', name: 'N+ SiC Substrate', x: 60, y: 380, w: 720, h: 100,
                mat: 'n_sub', label: 'N⁺ SiC Sub', thin: false, visible: true, locked: false,
              },
              ly_s010_film: {
                id: 'ly_s010_film', type: 'layer', name: 'S010 Base Oxide', x: 60, y: 330, w: 720, h: 28,
                mat: 'oxide', label: 'Remaining Oxide (CMP)', thin: false, visible: true, locked: false,
              },
              ly_epi: {
                id: 'ly_epi', type: 'layer', name: 'N- Drift EPI', x: 60, y: 170, w: 720, h: 160,
                mat: 'n_drift', label: 'N⁻ Drift EPI', thin: false, visible: true, locked: false,
              },
              tr_gate: {
                id: 'tr_gate', type: 'trench', name: 'Gate Trench', x: 360, y: 170, w: 110, h: 170,
                taper: 8, radius: 14, oxideThick: 12, bottomEtch: false, splitPoly: false,
                oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.92,
                visible: true, locked: false,
              },
            },
            bindings: [],
          },
        },
        [secB]: { sectionId: secB, mode: 'carry_forward', syncState: 'synced' },
      },
    },
  ]

  // Fill S080..S190 (carry_forward, independent branch, duplicate names, metrology, etc.)
  const midNames = [
    ['S080', 'RCA Clean', 'Clean', false],
    ['S090', 'P-Base Implant', 'Implant', true],
    ['S100', 'N+ Source Implant', 'Implant', false],
    ['S110', 'Activation Anneal', 'Thermal', false],
    ['S120', 'RCA Clean', 'Clean', false], // Duplicate station name
    ['S130', 'ILD Cap Oxide Dep (+100 nm)', 'Dep', true],
    ['S140', 'Contact Photo', 'Photo', false],
    ['S150', 'Contact Etch', 'Etch', true],
    ['S160', 'Barrier Metal Dep', 'Metal', false],
    ['S170', 'AlCu Metal Dep', 'Metal', true],
    ['S180', 'Metal Pattern Etch', 'Etch', false],
    ['S190', 'Passivation Dep', 'Dep', false],
  ] as const

  midNames.forEach(([code, name, cat, keyStep], idx) => {
    const order = 8 + idx
    const isIld = code === 'S130'
    steps.push({
      id: `stp_${code.slice(1)}`,
      sourceKey: `SIC20-${String(order * 10).padStart(4, '0')}`,
      stepCode: code,
      name,
      order,
      category: cat,
      keyStep,
      rawParams: isIld ? { thickness: 100 } : undefined,
      rawUnit: isIld ? 'nm' : undefined,
      sections: {
        [secA]: isIld
          ? {
              sectionId: secA,
              mode: 'delta_commands',
              syncState: 'synced',
              commands: [
                {
                  type: 'node.add',
                  node: {
                    id: 'ly_ild_cap', type: 'layer', name: 'ILD Cap Oxide', x: 60, y: 142, w: 720, h: 28,
                    mat: 'oxide', label: 'ILD Cap (+100 nm)', thin: true, visible: true, locked: false,
                    specs: {
                      thickness: {
                        nominal: 100, min: 85, max: 115, designValue: 100, unit: 'nm',
                        location: 'gate_center',
                      },
                    },
                  },
                },
              ],
            }
          : {
              sectionId: secA,
              mode: 'carry_forward',
              independentBranch: code === 'S110',
              syncState: 'synced',
            },
        [secB]: { sectionId: secB, mode: 'carry_forward', syncState: 'synced' },
      },
    })
  })

  // S200 Final Inspection / Pad Open
  steps.push({
    id: 'stp_200',
    sourceKey: 'SIC20-0200',
    stepCode: 'S200',
    name: 'Final Pad Open & Inspection',
    order: 20,
    category: 'Metrology',
    keyStep: true,
    sections: {
      [secA]: { sectionId: secA, mode: 'carry_forward', syncState: 'synced' },
      [secB]: { sectionId: secB, mode: 'carry_forward', syncState: 'synced' },
    },
  })

  return {
    schemaVersion: SPROFILE_SCHEMA_VERSION,
    id: 'doc_flow_20_demo',
    name: 'SiC_DoubleTrench_20Step_Flow',
    updatedAt: '2027-01-02T00:00:00.000Z',
    pubStyle: 'corporate',
    activeArtboardId: 'ab_1',
    artboards: [
      {
        id: 'ab_1',
        name: "A–A' Gate Trench",
        subtitle: '20-Step Process Timeline',
        width: 860,
        height: 520,
        scaleMode: 'engineering_schematic',
        nodeIds: ['ly_sub', 'ly_s010_film'],
      },
    ],
    nodes: {
      ly_sub: {
        id: 'ly_sub', type: 'layer', name: 'N+ SiC Substrate', x: 60, y: 380, w: 720, h: 100,
        mat: 'n_sub', label: 'N⁺ SiC Sub', thin: false, visible: true, locked: false,
      },
      ly_s010_film: {
        id: 'ly_s010_film', type: 'layer', name: 'S010 Base Oxide', x: 60, y: 330, w: 720, h: 50,
        mat: 'oxide', label: 'Base Oxide (200 nm)', thin: false, visible: true, locked: false,
        specs: {
          thickness: { nominal: 200, min: 160, max: 220, designValue: 200, unit: 'nm', location: 'gate_center' },
        },
      },
    },
    bindings: [],
    components: [],
    processFlow: {
      id: 'flow_sic_20',
      name: 'SiC 1200V Double-Trench (20 Steps)',
      product: { productCode: 'PRD-SIC1200-A', platformTag: 'SiC-1200V', deviceStructure: 'Double Trench' },
      sections: [
        { id: secA, name: "A–A'", label: 'Gate Trench Active', baseArtboardId: 'ab_1' },
        { id: secB, name: "B–B'", label: 'Edge Termination', baseArtboardId: 'ab_1' },
      ],
      activeSectionId: secA,
      variants: [
        { id: 'var_base', name: 'Baseline', createdAt: '2027-01-02T00:00:00.000Z', stepOverrides: {} },
      ],
      activeVariantId: 'var_base',
      activeStepId: 'stp_010',
      viewPhase: 'after',
      steps,
    },
    designChecks: [
      {
        id: 'chk_s010_init',
        name: 'S010 初始膜厚規格',
        scope: 'step_after',
        stepId: 'stp_010',
        sectionId: secA,
        exprKind: 'single_value',
        terms: [{ ref: { stepId: 'stp_010', sectionId: secA, nodeId: 'ly_s010_film', paramKey: 'thickness', location: 'gate_center', direction: 'vertical', label: 'S010 初始膜厚' }, sign: 1 }],
        min: 160,
        max: 220,
        nominal: 200,
        unit: 'nm',
        sourceRef: 'SPEC-OX-01',
        version: 'v1',
        enabled: true,
      },
      {
        id: 'chk_s030_rem',
        name: 'S030 蝕刻後剩餘厚度',
        scope: 'step_after',
        stepId: 'stp_030',
        sectionId: secA,
        exprKind: 'difference',
        terms: [
          { ref: { stepId: 'stp_010', sectionId: secA, nodeId: 'ly_s010_film', paramKey: 'thickness', location: 'gate_center', direction: 'vertical', label: 'S010 初始膜厚' }, sign: 1 },
          { ref: { stepId: 'stp_030', constantOffset: { value: 120, unit: 'nm', label: 'S030 蝕刻移除量', source: 'Etch Recipe' } }, sign: -1 },
        ],
        min: 60,
        unit: 'nm',
        sourceRef: 'SPEC-REM-03',
        version: 'v1',
        enabled: true,
      },
      {
        id: 'chk_final_total',
        name: 'Final 總介電層厚度',
        scope: 'final',
        sectionId: secA,
        exprKind: 'sum',
        terms: [
          { ref: { stepId: 'stp_010', sectionId: secA, nodeId: 'ly_s010_film', paramKey: 'thickness', location: 'gate_center', direction: 'vertical', label: 'S010 初始膜厚' }, sign: 1 },
          { ref: { stepId: 'stp_030', constantOffset: { value: 120, unit: 'nm', label: 'S030 蝕刻移除量' } }, sign: -1 },
          { ref: { stepId: 'stp_130', sectionId: secA, nodeId: 'ly_ild_cap', paramKey: 'thickness', location: 'gate_center', direction: 'vertical', label: 'S130 ILD 追加膜厚' }, sign: 1 },
        ],
        min: 160,
        unit: 'nm',
        sourceRef: 'SPEC-FINAL-01',
        version: 'v1',
        enabled: true,
      },
    ],
    provenance: { source: 'synthetic_template', note: 'Phase 4 Wave 1 20-step synthetic reference flow' },
  }
}

/**
 * Generates a realistic 356-step synthetic enterprise-scale Flow (leading zeros, duplicate names,
 * mixed sheets, units, missing values, non-geometric clean/metrology steps, key steps, manual station, and cross-layer checks).
 */
export function create356StepSyntheticDocument(): ProfileDocument {
  const base = create20StepDemoDocument()
  base.id = 'doc_flow_356_synthetic'
  base.name = 'Fab_356Step_Synthetic_Flow'
  const flow = base.processFlow!
  flow.id = 'flow_fab_356'
  flow.name = '356-Step Synthetic Fab Flow (Leading Zeros & Duplicates)'
  flow.sourceFile = {
    name: 'synthetic_356_steps.xlsx',
    sheet: 'Flow_Main',
    importedAt: '2027-01-02T00:00:00.000Z',
    rowCount: 356,
  }

  const secA = flow.sections[0].id
  const secB = flow.sections[1].id
  const repeatingTemplates = [
    { name: 'RCA Pre-Clean', cat: 'Clean', unit: undefined },
    { name: 'Inline CD-SEM Metrology', cat: 'Metrology', unit: 'nm' },
    { name: 'Photo Resist Coat & Bake', cat: 'Photo', unit: 'um' },
    { name: 'Dry Etch Trim', cat: 'Etch', unit: 'nm' },
    { name: 'Ash & Wet Strip', cat: 'Clean', unit: undefined },
    { name: 'Oxide Liner Dep', cat: 'Oxide', unit: 'A' },
    { name: 'Thermal Anneal', cat: 'Thermal', unit: undefined },
    { name: 'Defect Inspection', cat: 'Metrology', unit: undefined },
  ]

  // Keep the first 20 rich steps, then append steps 21..356 with leading zeros ("0210".."3560")
  for (let n = 21; n <= 356; n++) {
    const tpl = repeatingTemplates[(n - 21) % repeatingTemplates.length]
    const code = String(n * 10).padStart(4, '0')
    const isPending = n % 37 === 0 // ~9 pending steps scattered across the 356-step flow
    const isKey = n % 40 === 0 || n === 356
    flow.steps.push({
      id: `stp_syn_${String(n).padStart(3, '0')}`,
      sourceKey: `FAB356-${code}`,
      stepCode: code,
      name: tpl.name,
      order: n,
      category: tpl.cat,
      keyStep: isKey,
      sourceRow: n + 1,
      sourceSheet: n <= 180 ? 'FEOL_Flow' : 'BEOL_Flow',
      rawParams: tpl.unit ? { target: (n % 5 + 1) * 20 } : undefined,
      rawUnit: tpl.unit,
      sections: {
        [secA]: {
          sectionId: secA,
          mode: isPending ? 'pending' : 'carry_forward',
          syncState: isPending ? 'pending' : 'synced',
        },
        [secB]: {
          sectionId: secB,
          mode: 'carry_forward',
          syncState: 'synced',
        },
      },
    })
  }
  return base
}
