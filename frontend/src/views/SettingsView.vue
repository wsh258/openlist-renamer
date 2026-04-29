<template>
  <AppShell>
    <div class="panel">
      <div class="row" style="justify-content: space-between">
        <h2>OpenList</h2>
        <div class="row">
          <el-button @click="testOpenList" :loading="testing.openlist">测试连接</el-button>
          <el-button type="primary" @click="saveOpenList">保存 OpenList</el-button>
        </div>
      </div>
      <el-form label-width="150px">
        <el-form-item label="OpenList 地址">
          <el-input v-model="openlist.openlistBaseUrl" placeholder="http://127.0.0.1:5244 或 https://example.com" />
        </el-form-item>
        <el-form-item label="OpenList Token">
          <el-input v-model="openlist.openlistToken" type="password" show-password placeholder="留空表示不修改已保存 Token" />
        </el-form-item>
      </el-form>
      <el-alert v-if="status.openlist" :title="status.openlist" :type="statusType.openlist" show-icon />
    </div>

    <div class="panel section">
      <div class="row" style="justify-content: space-between">
        <h2>TMDB</h2>
        <div class="row">
          <el-button @click="testTmdb" :loading="testing.tmdb">测试连接</el-button>
          <el-button type="primary" @click="saveTmdb">保存 TMDB</el-button>
        </div>
      </div>
      <el-form label-width="150px">
        <el-form-item label="TMDB Token/API Key">
          <el-input v-model="tmdb.tmdbAccessToken" type="password" show-password placeholder="支持 API Read Access Token 或 v3 API Key；留空不修改" />
        </el-form-item>
        <el-form-item label="TMDB 语言">
          <el-input v-model="tmdb.tmdbLanguage" />
        </el-form-item>
      </el-form>
      <el-alert v-if="status.tmdb" :title="status.tmdb" :type="statusType.tmdb" show-icon />
    </div>

    <div class="panel section">
      <div class="row" style="justify-content: space-between">
        <h2>AI / OpenAI 兼容接口</h2>
        <div class="row">
          <el-button @click="testAi" :loading="testing.ai">测试连接</el-button>
          <el-button type="primary" @click="saveAi">保存 AI</el-button>
        </div>
      </div>
      <el-form label-width="150px">
        <el-form-item label="AI Base URL">
          <el-input v-model="ai.aiBaseUrl" placeholder="https://api.openai.com/v1" />
        </el-form-item>
        <el-form-item label="AI Key">
          <el-input v-model="ai.aiApiKey" type="password" show-password placeholder="留空表示不修改已保存 Key" />
        </el-form-item>
        <el-form-item label="AI Model">
          <el-input v-model="ai.aiModel" />
        </el-form-item>
      </el-form>
      <el-alert v-if="status.ai" :title="status.ai" :type="statusType.ai" show-icon />
    </div>

    <div class="panel section">
      <h2>管理员密码</h2>
      <el-form label-width="150px">
        <el-form-item label="用户名"><el-input v-model="account.username" /></el-form-item>
        <el-form-item label="新密码"><el-input v-model="account.password" type="password" show-password /></el-form-item>
        <el-button type="primary" @click="changePassword">修改密码</el-button>
      </el-form>
    </div>
  </AppShell>
</template>

<script setup lang="ts">
import { onMounted, reactive } from "vue";
import { ElMessage } from "element-plus";
import { api } from "../api";
import AppShell from "../components/AppShell.vue";

type AlertType = "success" | "warning" | "info" | "error";

const openlist = reactive({ openlistBaseUrl: "", openlistToken: "" });
const tmdb = reactive({ tmdbAccessToken: "", tmdbLanguage: "zh-CN" });
const ai = reactive({ aiBaseUrl: "https://api.openai.com/v1", aiApiKey: "", aiModel: "gpt-4.1-mini" });
const account = reactive({ username: "admin", password: "" });
const testing = reactive({ openlist: false, tmdb: false, ai: false });
const status = reactive({ openlist: "", tmdb: "", ai: "" });
const statusType = reactive<Record<"openlist" | "tmdb" | "ai", AlertType>>({ openlist: "info", tmdb: "info", ai: "info" });
const secretConfigured = reactive<Record<string, boolean>>({});

onMounted(async () => {
  const { data } = await api.get("/config");
  openlist.openlistBaseUrl = typeof data.openlistBaseUrl === "string" ? data.openlistBaseUrl : "";
  tmdb.tmdbLanguage = typeof data.tmdbLanguage === "string" ? data.tmdbLanguage : "zh-CN";
  ai.aiBaseUrl = typeof data.aiBaseUrl === "string" ? data.aiBaseUrl : "https://api.openai.com/v1";
  ai.aiModel = typeof data.aiModel === "string" ? data.aiModel : "gpt-4.1-mini";
  for (const key of ["openlistToken", "tmdbAccessToken", "aiApiKey"]) secretConfigured[key] = data[key] === true;
});

async function saveOpenList() {
  await saveGroup("/config/openlist", openlist, "OpenList 配置已保存");
}

async function saveTmdb() {
  await saveGroup("/config/tmdb", tmdb, "TMDB 配置已保存");
}

async function saveAi() {
  await saveGroup("/config/ai", ai, "AI 配置已保存");
}

async function saveGroup(url: string, data: Record<string, string>, message: string) {
  await api.put(url, payloadWithoutEmptyExistingSecrets(data));
  ElMessage.success(message);
}

async function testOpenList() {
  await testGroup("openlist", "/config/openlist/test");
}

async function testTmdb() {
  await testGroup("tmdb", "/config/tmdb/test");
}

async function testAi() {
  await testGroup("ai", "/config/ai/test");
}

async function testGroup(key: "openlist" | "tmdb" | "ai", url: string) {
  testing[key] = true;
  status[key] = "";
  try {
    const { data } = await api.post(url);
    status[key] = data.message || `连接成功：${JSON.stringify(data)}`;
    statusType[key] = data.ok === false ? "warning" : "success";
  } catch (err: any) {
    status[key] = err.response?.data?.message || "连接失败";
    statusType[key] = "error";
  } finally {
    testing[key] = false;
  }
}

async function changePassword() {
  await api.post("/auth/password", account);
  account.password = "";
  ElMessage.success("密码已修改");
}

function payloadWithoutEmptyExistingSecrets(data: Record<string, string>) {
  const secretKeys = new Set(["openlistToken", "tmdbAccessToken", "aiApiKey"]);
  return Object.fromEntries(
    Object.entries(data).filter(([key, value]) => !(secretKeys.has(key) && secretConfigured[key] && !value))
  );
}
</script>

<style scoped>
.section {
  margin-top: 16px;
}
</style>
