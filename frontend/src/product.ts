import type {Product} from './shared/workspace'
import Preview from './features/preview/Page.vue'

export const product: Product = {
  name: 'Profile Studio',
  layout: 'top',
  theme: 'slate',
  pages: [
    {path: 'studio', title: '剖面工作台', component: Preview, width: 'canvas'},
  ]
}
