import type {Product} from './shared/workspace'
import StudioPage from './features/profile/StudioPage.vue'

export const product: Product = {
  name: 'Profile Studio',
  layout: 'top',
  theme: 'slate',
  pages: [
    {path: 'studio', title: '剖面工作台', component: StudioPage, width: 'canvas'},
  ]
}
