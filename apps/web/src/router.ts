import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import LoginView from '@/views/LoginView.vue'
import ReviewsView from '@/views/ReviewsView.vue'
import SkillBrowserView from '@/views/SkillBrowserView.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/skills/:slug', name: 'skill-browser', component: SkillBrowserView, props: true },
    { path: '/reviews', name: 'reviews', component: ReviewsView },
    { path: '/login', name: 'login', component: LoginView },
  ],
})
