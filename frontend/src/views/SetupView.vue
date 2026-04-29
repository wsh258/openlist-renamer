<template>
  <div class="setup">
    <el-form class="setup-panel" label-width="140px" @submit.prevent="submit">
      <h2>首次初始化</h2>
      <el-form-item label="管理员用户名" required>
        <el-input v-model="form.username" autocomplete="username" />
      </el-form-item>
      <el-form-item label="管理员密码" required>
        <el-input v-model="form.password" type="password" show-password autocomplete="new-password" />
      </el-form-item>
      <el-divider />
      <el-form-item label="OpenList 地址">
        <el-input v-model="form.openlistBaseUrl" placeholder="https://your-openlist.example.com" />
      </el-form-item>
      <el-form-item label="OpenList Token">
        <el-input v-model="form.openlistToken" type="password" show-password />
      </el-form-item>
      <el-form-item label="TMDB Token">
        <el-input v-model="form.tmdbAccessToken" type="password" show-password />
      </el-form-item>
      <el-form-item label="TMDB 语言">
        <el-input v-model="form.tmdbLanguage" />
      </el-form-item>
      <el-form-item label="AI Base URL">
        <el-input v-model="form.aiBaseUrl" />
      </el-form-item>
      <el-form-item label="AI Key">
        <el-input v-model="form.aiApiKey" type="password" show-password />
      </el-form-item>
      <el-form-item label="AI Model">
        <el-input v-model="form.aiModel" />
      </el-form-item>
      <el-alert v-if="error" :title="error" type="error" show-icon style="margin-bottom: 12px" />
      <el-button type="primary" native-type="submit" :loading="loading">完成初始化</el-button>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { api } from "../api";

const router = useRouter();
const loading = ref(false);
const error = ref("");
const form = reactive({
  username: "admin",
  password: "",
  openlistBaseUrl: "",
  openlistToken: "",
  tmdbAccessToken: "",
  tmdbLanguage: "zh-CN",
  aiBaseUrl: "https://api.openai.com/v1",
  aiApiKey: "",
  aiModel: "gpt-4.1-mini"
});

async function submit() {
  if (!form.username.trim() || !form.password) {
    error.value = "请填写管理员用户名和密码";
    return;
  }
  loading.value = true;
  error.value = "";
  try {
    await api.post("/auth/setup", form);
    await router.push("/");
  } catch (err: any) {
    error.value = err.response?.data?.message || "初始化失败，请查看容器日志";
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.setup {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
}
.setup-panel {
  width: min(720px, 100%);
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 24px;
}
</style>
