import { createRouter, createWebHistory } from 'vue-router';
import { updateHead } from './head';
import HomePage from './pages/HomePage.vue';
import ToolPage from './pages/ToolPage.vue';
import { findTool } from './tools/registry';

// hash 方式だった頃の URL（/#/tools/<id>）で開かれたら、今の URL に置き換える。
if (location.hash.startsWith('#/')) {
  history.replaceState(history.state, '', location.hash.slice(1));
}

// 直接開かれた URL にも index.html を返すよう、wrangler.jsonc で SPA のフォールバックを有効にしている。
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: HomePage },
    { path: '/tools/:id', name: 'tool', component: ToolPage, props: true },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
});

router.afterEach((to) => {
  updateHead(to.name === 'tool' ? findTool(String(to.params.id)) : undefined);
});
