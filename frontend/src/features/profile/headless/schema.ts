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
    aiAllowed: false,
    required: ['name'],
    properties: { name: { type: 'string', description: '新文件名稱' } },
  },
  {
    type: 'doc.set_scale_mode',
    description: '切換畫板比例模式 (schematic | calibrated | engineering_schematic)',
    aiAllowed: false,
    required: ['scaleMode'],
    properties: {
      artboardId: { type: 'string', description: '目標畫板 ID（省略則為目前畫板）' },
      scaleMode: { type: 'string', description: '比例模式' },
    },
  },
  {
    type: 'doc.create_artboard',
    description: '建立或複製畫板（完整重建內部引用與 bindings；AI 可用來建立多站關鍵剖面畫板，上限 20 張）',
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
    aiAllowed: false,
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
    aiAllowed: false,
    required: ['artboardId'],
    properties: { artboardId: { type: 'string', description: '畫板 ID' } },
  },
  {
    type: 'doc.auto_tidy',
    description: '整理圖面標註避讓與座標對齊（不改工程尺寸）',
    aiAllowed: false,
    required: [],
    properties: { artboardId: { type: 'string', description: '目標畫板 ID（選填）' } },
  },
  {
    type: 'style.set_publication',
    description: '切換出版風格 (corporate | ieee | cad | monochrome)',
    aiAllowed: false,
    required: ['preset'],
    properties: { preset: { type: 'string', description: '出版風格名稱' } },
  },
  {
    type: 'node.add',
    description: '目前畫板新增 layer、implant、trench、path（自由多邊形／Bézier 曲線，2–256 錨點，適合 LOCOS 鳥嘴與共形 ONO/TEOS 包覆層）、dimension 或 callout。工程規格以 spec.set 另加',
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
      patch: { type: 'object', description: '僅可變更選取物件的數值、材料、標註和局部開關，禁止來源、鎖、識別、規格、依附與模組欄位' },
    },
  },
  {
    type: 'node.delete',
    description: '刪除指定節點並清理關聯 bindings',
    aiAllowed: false,
    required: ['ids'],
    properties: { ids: { type: 'array', description: '節點 ID 陣列' } },
  },
  {
    type: 'node.duplicate',
    description: '複製節點與群組子圖並完整重建內部引用',
    aiAllowed: false,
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
    aiAllowed: false,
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
    aiAllowed: false,
    required: ['ids'],
    properties: {
      ids: { type: 'array', description: '節點 ID 陣列' },
      axisX: { type: 'number', description: '鏡射軸 X 座標（選填）' },
    },
  },
  {
    type: 'node.group',
    description: '將多個節點組成群組',
    aiAllowed: false,
    required: ['ids'],
    properties: {
      ids: { type: 'array', description: '至少 2 個節點 ID' },
      name: { type: 'string', description: '群組名稱（選填）' },
    },
  },
  {
    type: 'node.ungroup',
    description: '解散指定群組',
    aiAllowed: false,
    required: ['groupId'],
    properties: { groupId: { type: 'string', description: '群組 ID' } },
  },
  {
    type: 'node.boolean',
    description: 'Clipper2 布林運算 (union | subtract | intersect | exclude)；AI 僅限操作目前畫板中未鎖定之 ai_candidate 物件（用於 Contact/Via 蝕刻挖洞 subtract 或合併 union）',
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
    aiAllowed: false,
    required: ['id'],
    properties: { id: { type: 'string', description: '節點 ID' } },
  },
  {
    type: 'trench.remove_film_region',
    description: '僅用於溝槽（trench）底部去膜或恢復底膜（AI 限 ai_candidate 溝槽）；一般絕緣層蝕刻挖洞請改用 node.boolean (subtract)',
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
    aiAllowed: false,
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
    aiAllowed: false,
    required: ['componentId'],
    properties: {
      componentId: { type: 'string', description: '元件 ID' },
      x: { type: 'number', description: '落點 X' },
      y: { type: 'number', description: '落點 Y' },
    },
  },
  {
    type: 'spec.set',
    description: 'AI 只允許為未綁定的欄位新增長度規格（與畫面尺寸分離），單位支援 nm、um、A（埃，10 Å = 1 nm）',
    aiAllowed: true,
    required: ['nodeId', 'paramKey', 'spec'],
    properties: {
      nodeId: { type: 'string', description: '目標節點 ID' },
      paramKey: { type: 'string', description: '參數鍵（如 oxideThick, depth, thickness）' },
      spec: { type: 'object', description: '{ nominal?, min?, max?, unit: nm|um|A }' },
    },
  },
  {
    type: 'spec.create_shared',
    description: '建立文件內共用規格變數並可同時綁定多個節點參數',
    aiAllowed: false,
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
    aiAllowed: false,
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
    aiAllowed: false,
    required: ['nodeId', 'paramKey'],
    properties: {
      nodeId: { type: 'string', description: '節點 ID' },
      paramKey: { type: 'string', description: '參數鍵' },
    },
  },
  {
    type: 'artboard.sync_style',
    description: 'AI 僅限來源和目標同為目前畫板，透過 styleOverrides 設定 fontSize、strokeWidth 或 showLegend',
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
    description: 'AI 僅允許授權的固定版本 pinned',
    aiAllowed: true,
    required: ['moduleId', 'moduleName', 'versionNum', 'mode', 'nodes'],
    properties: {
      moduleId: { type: 'string', description: '模組 ID' },
      versionNum: { type: 'number', description: '固定版本號' },
      mode: { type: 'string', description: 'pinned | clone' },
      nodes: { type: 'array', description: '模組節點定義' },
    },
  },
  {
    type: 'dim.auto_generate',
    description: '依確定性幾何特徵與已知工程規格自動產生標線候選（不以示意像素充數、自動去重、支援選取或全畫板）',
    aiAllowed: true,
    required: [],
    properties: {
      artboardId: { type: 'string', description: '目標畫板 ID（選填，省略為目前畫板）' },
      targetIds: { type: 'array', description: '限定結構節點 ID 陣列（省略則為目前畫板全部可見結構）' },
      candidateKeys: { type: 'array', description: '僅採用指定的 autoKey 候選清單（選填）' },
      includeMissingSpec: { type: 'boolean', description: '是否包含尚無規格值的名稱標線候選' },
    },
  },
  {
    type: 'dim_group.create',
    description: '建立標線分層群組（獨立於圖形圖層與製程站序）',
    aiAllowed: true,
    required: ['name'],
    properties: {
      id: { type: 'string', description: '自訂群組 ID（選填）' },
      name: { type: 'string', description: '群組名稱（如 Trench Geometry / Oxide Thickness）' },
      color: { type: 'string', description: '標線群組識別色（選填）' },
      visible: { type: 'boolean', description: '初始可見性（預設 true）' },
    },
  },
  {
    type: 'dim_group.update',
    description: '修改標線分層群組名稱、顏色或可見性',
    aiAllowed: false,
    required: ['id'],
    properties: {
      id: { type: 'string', description: '標線群組 ID' },
      name: { type: 'string', description: '新名稱' },
      visible: { type: 'boolean', description: '是否顯示' },
    },
  },
  {
    type: 'dim_group.delete',
    description: '刪除標線分層群組（不刪除標線本體，可重新指派群組）',
    aiAllowed: false,
    required: ['id'],
    properties: {
      id: { type: 'string', description: '標線群組 ID' },
      reassignToGroupId: { type: 'string', description: '成員改派至目標群組 ID（選填）' },
    },
  },
  {
    type: 'dim_group.set_visibility',
    description: '批次設定多個標線群組的可見性（支援獨顯與恢復原組合，一次 Undo）',
    aiAllowed: false,
    required: ['visibility'],
    properties: {
      visibility: { type: 'object', description: 'Record<groupId, boolean>' },
    },
  },
  {
    type: 'dim.assign_group',
    description: '將多筆尺寸標線移動至指定標線群組',
    aiAllowed: false,
    required: ['ids', 'dimGroupId'],
    properties: {
      ids: { type: 'array', description: 'DimensionNode ID 陣列' },
      dimGroupId: { type: 'string', description: '目標群組 ID 或 null（未分組）' },
    },
  },
  {
    type: 'spec.add_measurement',
    description: '新增被動外部實測紀錄至指定工程規格（永不覆寫設計規格值）',
    aiAllowed: false,
    required: ['nodeId', 'paramKey', 'measurement'],
    properties: {
      nodeId: { type: 'string', description: '節點 ID' },
      paramKey: { type: 'string', description: '規格參數鍵' },
      measurement: { type: 'object', description: '{ value, unit, source, location?, calibrated? }' },
    },
  },
  {
    type: 'spec.remove_measurement',
    description: '移除指定的外部實測對照紀錄',
    aiAllowed: false,
    required: ['nodeId', 'paramKey', 'measurementId'],
    properties: {
      nodeId: { type: 'string', description: '節點 ID' },
      paramKey: { type: 'string', description: '規格參數鍵' },
      measurementId: { type: 'string', description: '實測紀錄 ID' },
    },
  },
  {
    type: 'flow.init',
    description: '為文件建立製程站序時間軸（可選從目前畫板建立初始基準站）',
    aiAllowed: false,
    required: ['name'],
    properties: {
      name: { type: 'string', description: '流程名稱' },
      seedFromCurrentArtboard: { type: 'boolean', description: '是否以目前畫板建立首站檢查點' },
    },
  },
  {
    type: 'flow.import_steps',
    description: '匯入有序製程站表（以穩定識別與 sourceKey 配對，保留前導零與重複站名）',
    aiAllowed: false,
    required: ['rows'],
    properties: {
      rows: { type: 'array', description: '有序站點清單' },
      defaultMode: { type: 'string', description: '新站預設狀態（預設 pending，不可偽裝完成）' },
    },
  },
  {
    type: 'flow.step_set_commands',
    description: '為指定站點與切面設定可重播幾何命令（AI 候選隔離驗證，不覆寫人工站或固定基準）',
    aiAllowed: true,
    required: ['stepId', 'commands'],
    properties: {
      stepId: { type: 'string', description: '穩定站點識別碼' },
      sectionId: { type: 'string', description: '切面識別碼（省略為目前切面）' },
      commands: { type: 'array', description: 'SemanticCommand[]' },
    },
  },
  {
    type: 'flow.variant_create',
    description: '從固定基準建立獨立實驗方案（修改實驗不污染原始版本）',
    aiAllowed: false,
    required: ['name'],
    properties: {
      name: { type: 'string', description: '實驗方案名稱（如 Exp A）' },
      baseVariantId: { type: 'string', description: '來源基準方案 ID' },
    },
  },
  {
    type: 'design_check.upsert',
    description: '建立或更新跨 Layer / 跨站 / Final 設計規格檢查規則（AI 禁止自動修改界限）',
    aiAllowed: false,
    required: ['rule'],
    properties: {
      rule: { type: 'object', description: 'DesignSpecRule 定義' },
    },
  },
]
