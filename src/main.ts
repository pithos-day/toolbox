import { createApp } from 'vue';
import App from './App.vue';
import { createStuccoTile } from './background/stucco';
import { router } from './router';
import './styles/app.css';

const stucco = createStuccoTile();
if (stucco) {
  document.documentElement.style.setProperty('--stucco', `url("${stucco}")`);
}

createApp(App).use(router).mount('#app');
