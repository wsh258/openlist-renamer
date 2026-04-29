import { createRouter, createWebHistory } from "vue-router";
import { api } from "./api";
import LoginView from "./views/LoginView.vue";
import SetupView from "./views/SetupView.vue";
import TasksView from "./views/TasksView.vue";
import TaskDetailView from "./views/TaskDetailView.vue";
import SettingsView from "./views/SettingsView.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/login", component: LoginView },
    { path: "/setup", component: SetupView },
    { path: "/", component: TasksView },
    { path: "/tasks/:id", component: TaskDetailView },
    { path: "/settings", component: SettingsView }
  ]
});

router.beforeEach(async (to) => {
  const { data } = await api.get("/auth/setup-status");
  if (data.setupRequired) return to.path === "/setup" ? true : "/setup";
  if (to.path === "/setup") return "/login";
  if (to.path === "/login") return true;
  try {
    await api.get("/auth/me");
    return true;
  } catch {
    return "/login";
  }
});
