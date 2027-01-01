<script setup lang="ts">
import {computed} from 'vue'
import type {StudioStore} from '../state/studioStore'
import type {ReferenceImage} from '../document/types'
import {reading,transform} from '../document/sem'

const props=defineProps<{store:StudioStore;image:ReferenceImage}>()
const ui=props.store.ui
const board=computed(()=>transform(props.image).board)
const rows=computed(()=>{
  const ab=props.store.activeArtboard.value
  const saved=(ab.semLines??[]).filter(l=>ui.sem.lines && l.imageId===props.image.imageId).map(l=>{
    const nm=reading(ab,l)
    return {...l,label:l.label+(nm===undefined?'':' '+nm.toFixed(1)+' nm'),color:ui.sem.focus===l.id?'#fde047':'#2dd4bf'}
  })
  const pending=ui.sem.preview?ui.sem.drafts.map((l,i)=>({...l,id:'draft'+i,color:l.warning?'#fb7185':'#fbbf24'})):[]
  return [...saved,...pending].map(l=>({...l,a:board.value(l.a),b:board.value(l.b)}))
})
</script>

<template>
  <g data-export-exclude="true" font-size="11" font-weight="700" stroke-linecap="round" pointer-events="none">
    <g v-for="row in rows" :key="row.id" :stroke="row.color">
      <line :x1="row.a.x" :x2="row.b.x" :y1="row.a.y" :y2="row.b.y" stroke-width="1.8" :stroke-dasharray="row.id.startsWith('draft')?'4 3':undefined"/>
      <circle v-for="(p,i) in [row.a,row.b]" :key="i" :cx="p.x" :cy="p.y" r="2.4" fill="#101828"/>
      <text :x="row.b.x+5" :y="row.b.y-5" :fill="row.color" stroke="#101828" stroke-width="3" paint-order="stroke"
        pointer-events="visiblePainted" style="cursor:pointer" @pointerdown.stop="ui.sem.focus=row.id">{{row.label}}</text>
    </g>
    <polyline v-if="ui.sem.preview" :points="ui.sem.path.map(board).map(p=>p.x+','+p.y).join(' ')" fill="none" stroke="#f59e0b" stroke-width="2"/>
    <line v-if="ui.calibratePoints.length===1" :x1="ui.calibratePoints[0].x" :y1="ui.calibratePoints[0].y"
      :x2="ui.cursorWorld.x" :y2="ui.cursorWorld.y" stroke="#ef4444" stroke-dasharray="4 2"/>
  </g>
</template>
