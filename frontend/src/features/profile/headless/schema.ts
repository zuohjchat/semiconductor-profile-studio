export interface CommandSchemaEntry {
  type: string
  description: string
  aiAllowed: boolean
  required: string[]
  properties: Record<string, { type: string; description: string }>
}

export const COMMAND_SCHEMAS: CommandSchemaEntry[] = [
  {
    type: 'doc.rename',
    description: '重新命名剖面文件',
    aiAllowed: true,
    required: ['name'],
    properties: { name: { type: 'string', description: '新文件名稱' } },
  },
  {
    type: 'doc.set_scale_mode',
    description: '切換畫板比例模式 (schematic | calibrated | engineering_schematic)',
    aiAllowed: true,
    required: ['scaleMode'],
    properties: {
      artboardId: { type: 'string', description: '目標畫板 ID（省略則為目前畫板）' },
      scaleMode: { type: 'string', description: '比例模式' },
    },
  },
  {
    type: 'doc.create_artboard',
    description: '建立或複製畫板（完整重建內部引用與 bindings）',
    aiAllowed: true,
    required: ['name'],
    properties: {
      name: { type: 'string', description: '畫板名稱' },
      copyFromId: { type: 'string', description: '來源畫板 ID（選填）' },
      scaleMode: { type: 'string', description: '比例模式（選填）' },
    },
  },
  {
    type: 'doc.rename_artboard',
    description: '重新命名畫板或副標',
    aiAllowed: true,
    required: ['artboardId', 'name'],
    properties: {
      artboardId: { type: 'string', description: '畫板 ID' },
      name: { type: 'string', description: '新名稱' },
      subtitle: { type: 'string', description: '副標題（選填）' },
    },
  },
  {
    type: 'doc.delete_artboard',
    description: '刪除畫板（保護最後畫板與受保護來源節點）',
    aiAllowed: true,
    required: ['artboardId'],
    properties: { artboardId: { type: 'string', description: '畫板 ID' } },
  },
  {
    type: 'doc.auto_tidy',
    description: '整理圖面標註避讓與座標對齊（不改工程尺寸）',
    aiAllowed: true,
    required: [],
    properties: { artboardId: { type: 'string', description: '目標畫板 ID（選填）' } },
  },
  {
    type: 'style.set_publication',
    description: '切換出版風格 (corporate | ieee | cad | monochrome)',
    aiAllowed: true,
    required: ['preset'],
    properties: { preset: { type: 'string', description: '出版風格名稱' } },
  },
  {
    type: 'node.add',
    description: '新增參數化或自由路徑節點（拒收重複 ID 與偽造來源）',
    aiAllowed: true,
    required: ['node'],
    properties: {
      node: { type: 'object', description: '完整 ProfileNode 物件' },
      artboardId: { type: 'string', description: '目標畫板 ID（選填）' },
    },
  },
  {
    type: 'node.update',
    description: '局部更新節點屬性（受保護來源節點將回傳 PROVENANCE_PROTECTED）',
    aiAllowed: true,
    required: ['id', 'patch'],
    properties: {
      id: { type: 'string', description: '節點 ID' },
      patch: { type: 'object', description: '要更新的欄位' },
    },
  },
  {
    type: 'node.delete',
    description: '刪除指定節點並清理關聯 bindings',
    aiAllowed: true,
    required: ['ids'],
    properties: { ids: { type: 'array', description: '節點 ID 陣列' } },
  },
  {
    type: 'node.duplicate',
    description: '複製節點與群組子圖並完整重建內部引用',
    aiAllowed: true,
    required: ['ids'],
    properties: {
      ids: { type: 'array', description: '來源節點 ID 陣列' },
      offsetX: { type: 'number', description: 'X 偏移量' },
      offsetY: { type: 'number', description: 'Y 偏移量' },
    },
  },
  {
    type: 'node.array_horizontal',
    description: '水平等距陣列複製結構',
    aiAllowed: true,
    required: ['ids', 'count', 'pitch'],
    properties: {
      ids: { type: 'array', description: '節點 ID 陣列' },
      count: { type: 'number', description: '複製組數 (1..20)' },
      pitch: { type: 'number', description: '水平間距' },
    },
  },
  {
    type: 'node.mirror_horizontal',
    description: '沿軸線水平鏡射結構',
    aiAllowed: true,
    required: ['ids'],
    properties: {
      ids: { type: 'array', description: '節點 ID 陣列' },
      axisX: { type: 'number', description: '鏡射軸 X 座標（選填）' },
    },
  },
  {
    type: 'node.group',
    description: '將多個節點組成群組',
    aiAllowed: true,
    required: ['ids'],
    properties: {
      ids: { type: 'array', description: '至少 2 個節點 ID' },
      name: { type: 'string', description: '群組名稱（選填）' },
    },
  },
  {
    type: 'node.ungroup',
    description: '解散指定群組',
    aiAllowed: true,
    required: ['groupId'],
    properties: { groupId: { type: 'string', description: '群組 ID' } },
  },
  {
    type: 'node.boolean',
    description: 'Clipper2 布林運算 (union | subtract | intersect | exclude)',
    aiAllowed: true,
    required: ['ids', 'op'],
    properties: {
      ids: { type: 'array', description: '至少 2 個封閉形狀節點 ID' },
      op: { type: 'string', description: '布林運算類型' },
    },
  },
  {
    type: 'node.convert_to_path',
    description: '將參數元件轉為自由路徑（保留還原快照）',
    aiAllowed: true,
    required: ['id'],
    properties: { id: { type: 'string', description: '節點 ID' } },
  },
  {
    type: 'trench.remove_film_region',
    description: '溝槽底部去膜或恢復底膜',
    aiAllowed: true,
    required: ['id', 'region'],
    properties: {
      id: { type: 'string', description: '溝槽節點 ID' },
      region: { type: 'string', description: 'bottom | restore_bottom' },
    },
  },
  {
    type: 'node.align',
    description: '對齊與等距排列多個節點',
    aiAllowed: true,
    required: ['ids', 'mode'],
    properties: {
      ids: { type: 'array', description: '節點 ID 陣列' },
      mode: { type: 'string', description: 'left | centerX | top | distributeH' },
    },
  },
  {
    type: 'component.save',
    description: '將選取結構與內部綁定存為個人元件',
    aiAllowed: false,
    required: ['name', 'ids'],
    properties: {
      name: { type: 'string', description: '元件名稱' },
      ids: { type: 'array', description: '節點 ID 陣列' },
    },
  },
  {
    type: 'component.insert',
    description: '插入個人元件（自動配發獨立 ID 與內部引用）',
    aiAllowed: true,
    required: ['componentId'],
    properties: {
      componentId: { type: 'string', description: '元件 ID' },
      x: { type: 'number', description: '落點 X' },
      y: { type: 'number', description: '落點 Y' },
    },
  },
  {
    type: 'spec.set',
    description: '設定或更新節點的工程規格真值（與視覺尺寸分離，驗證 Min/Nominal/Max 與單位）',
    aiAllowed: true,
    required: ['nodeId', 'paramKey', 'spec'],
    properties: {
      nodeId: { type: 'string', description: '目標節點 ID' },
      paramKey: { type: 'string', description: '參數鍵（如 oxideThick, depth, thickness）' },
      spec: { type: 'object', description: '{ nominal?, min?, max?, unit: nm|um|deg|ratio }' },
    },
  },
  {
    type: 'spec.create_shared',
    description: '建立文件內共用規格變數並可同時綁定多個節點參數',
    aiAllowed: true,
    required: ['name', 'unit'],
    properties: {
      name: { type: 'string', description: '共用規格名稱（如 t_ox）' },
      nominal: { type: 'number', description: '標稱值' },
      min: { type: 'number', description: '下限' },
      max: { type: 'number', description: '上限' },
      unit: { type: 'string', description: '單位 (nm | um | deg | ratio)' },
      bindTargets: { type: 'array', description: '[{ nodeId, paramKey }]' },
    },
  },
  {
    type: 'spec.update_shared',
    description: '原子更新共用規格變數與所有已綁定節點（任一受限則保留原值）',
    aiAllowed: true,
    required: ['varId'],
    properties: {
      varId: { type: 'string', description: '共用變數 ID' },
      nominal: { type: 'number', description: '新標稱值' },
      min: { type: 'number', description: '新下限' },
      max: { type: 'number', description: '新上限' },
    },
  },
  {
    type: 'spec.unbind_shared',
    description: '解除指定節點參數與共用規格的關聯並保留當下有效值',
    aiAllowed: true,
    required: ['nodeId', 'paramKey'],
    properties: {
      nodeId: { type: 'string', description: '節點 ID' },
      paramKey: { type: 'string', description: '參數鍵' },
    },
  },
  {
    type: 'artboard.sync_style',
    description: '同步多畫板出版風格、字體與可靠對應標註位置（不更動工程數值）',
    aiAllowed: true,
    required: ['sourceArtboardId', 'targetArtboardIds'],
    properties: {
      sourceArtboardId: { type: 'string', description: '來源畫板 ID' },
      targetArtboardIds: { type: 'array', description: '目標畫板 ID 陣列' },
      syncAnnotations: { type: 'boolean', description: '是否同步可配對標註位置' },
    },
  },
  {
    type: 'module.insert',
    description: '插入共用 Process Module（支援固定版引用 pinned 或獨立複製 clone）',
    aiAllowed: true,
    required: ['moduleId', 'moduleName', 'versionNum', 'mode', 'nodes'],
    properties: {
      moduleId: { type: 'string', description: '模組 ID' },
      versionNum: { type: 'number', description: '固定版本號' },
      mode: { type: 'string', description: 'pinned | clone' },
      nodes: { type: 'array', description: '模組節點定義' },
    },
  },
]
