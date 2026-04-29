<template>
  <div class="login">
    <el-form class="login-panel" @submit.prevent="login">
      <h2>登录</h2>
      <el-form-item>
        <el-input v-model="username" placeholder="用户名" autocomplete="username" />
      </el-form-item>
      <el-form-item>
        <el-input v-model="password" placeholder="密码" type="password" show-password autocomplete="current-password" />
      </el-form-item>
      <el-alert v-if="error" :title="error" type="error" show-icon style="margin-bottom: 12px" />
      <el-button type="primary" native-type="submit" :loading="loading">登录</el-button>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { api } from "../api";

const router = useRouter();
const username = ref("admin");
const password = ref("");
const loading = ref(false);
const error = ref("");

async function login() {
  loading.value = true;
  error.value = "";
  try {
    await api.post("/auth/login", { username: username.value, password: password.value });
    await router.push("/");
  } catch (err: any) {
    error.value = err.response?.data?.message || "用户名或密码错误";
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login {
  min-height: 100vh;
  display: grid;
  place-items: center;
}
.login-panel {
  width: 360px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 24px;
}
</style>
