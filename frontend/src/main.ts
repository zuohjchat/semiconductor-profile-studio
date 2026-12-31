import {createApp} from 'vue'
import Shell from './shared/Shell.vue'
import {session} from './features/session/api'
import {product} from './product'
import './shared/styles/index.css'

document.documentElement.dataset.theme = product.theme
createApp(Shell, {product, session}).mount('#app')
