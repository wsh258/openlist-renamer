<template>
  <div class="shell">
    <header class="topbar">
      <strong>OpenList Media Renamer</strong>
      <div class="row">
        <el-button text @click="$router.push('/')">任务</el-button>
        <el-button text @click="$router.push('/settings')">设置</el-button>
        <el-button @click="logout">退出</el-button>
      </div>
    </header>
    <main class="content">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
import { api } from "../api";
import { useRouter } from "vue-router";

const router = useRouter();
async function logout() {
  await api.post("/auth/logout");
  await router.push("/login");
}
</script>
