<template>
  <AppShell>
    <div class="panel">
      <div class="row" style="justify-content: space-between">
        <h2>任务</h2>
        <div class="row">
          <el-input v-model="rootPath" placeholder="/影视" style="width: 320px" />
          <el-button @click="browse">浏览</el-button>
          <el-button type="primary" @click="createTask" :loading="creating">创建扫描任务</el-button>
          <el-button type="warning" @click="cancelActive">中断当前任务</el-button>
          <el-button type="danger" @click="clearRecords">清理任务记录</el-button>
        </div>
      </div>

      <el-alert v-if="pageError" :title="pageError" type="error" show-icon style="margin-bottom: 12px" />

      <el-dialog v-model="browserOpen" title="选择 OpenList 目录" width="720px">
        <div class="row" style="margin-bottom: 12px">
          <el-button @click="goParent">上级</el-button>
          <el-input v-model="browsePath" />
          <el-button @click="loadDirs">刷新</el-button>
        </div>
        <el-alert v-if="browseError" :title="browseError" type="error" show-icon style="margin-bottom: 12px" />
        <p class="muted">当前目录：{{ browsePath }}，子目录 {{ dirs.length }} 个</p>
        <el-table v-loading="browseLoading" :data="dirs" height="360" @row-dblclick="enterDir">
          <el-table-column prop="name" label="目录名" />
        </el-table>
        <template #footer>
          <el-button @click="browserOpen = false">取消</el-button>
          <el-button type="primary" @click="selectBrowsePath">选择当前目录</el-button>
        </template>
      </el-dialog>

      <el-table :data="tasks" @row-click="openTask">
        <el-table-column prop="rootPath" label="目录" />
        <el-table-column prop="status" label="状态" width="150" />
        <el-table-column prop="plannedCount" label="计划" width="90" />
        <el-table-column prop="successCount" label="成功" width="90" />
        <el-table-column prop="failedCount" label="失败" width="90" />
        <el-table-column prop="rollbackCount" label="回退" width="90" />
        <el-table-column prop="createdAt" label="创建时间" width="210" />
      </el-table>
      <p class="muted" style="margin-top: 12px">状态为 ready 表示计划已生成，需要进入任务详情页确认后才会执行重命名。</p>
    </div>
  </AppShell>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { api } from "../api";
import AppShell from "../components/AppShell.vue";

const router = useRouter();
const tasks = ref([]);
const rootPath = ref("/");
const browsePath = ref("/");
const browserOpen = ref(false);
const browseError = ref("");
const pageError = ref("");
const browseLoading = ref(false);
const creating = ref(false);
const dirs = ref<Array<{ name: string; is_dir: boolean | number }>>([]);
let timer: number | undefined;

async function load() {
  tasks.value = (await api.get("/tasks")).data;
}

async function createTask() {
  pageError.value = "";
  creating.value = true;
  try {
    const { data } = await api.post("/tasks", { rootPath: rootPath.value.trim() || "/", recursive: true });
    await router.push(`/tasks/${data.id}`);
  } catch (err: any) {
    pageError.value = err.response?.data?.message || "无法创建扫描任务";
  } finally {
    creating.value = false;
  }
}

async function cancelActive() {
  try {
    await api.post("/tasks/cancel-active");
    ElMessage.success("已请求中断当前任务");
    await load();
  } catch (err: any) {
    pageError.value = err.response?.data?.message || "无法中断当前任务";
  }
}

async function clearRecords() {
  await ElMessageBox.confirm("确定清理所有任务记录？这不会修改 OpenList 文件，但会删除本地任务和回退记录。", "确认清理", {
    type: "warning"
  });
  try {
    await api.post("/tasks/clear");
    ElMessage.success("任务记录已清理");
    await load();
  } catch (err: any) {
    pageError.value = err.response?.data?.message || "无法清理任务记录";
  }
}

async function openTask(row: { id: string }) {
  await router.push(`/tasks/${row.id}`);
}

async function browse() {
  browsePath.value = rootPath.value || "/";
  browserOpen.value = true;
  await loadDirs();
}

async function loadDirs() {
  browseError.value = "";
  browseLoading.value = true;
  try {
    const { data } = await api.get("/openlist/browse", { params: { path: browsePath.value } });
    dirs.value = data.filter((item: { is_dir: boolean | number }) => item.is_dir === true || item.is_dir === 1);
  } catch (err: any) {
    dirs.value = [];
    browseError.value = err.response?.data?.message || "无法浏览 OpenList 目录";
  } finally {
    browseLoading.value = false;
  }
}

async function enterDir(row: { name: string }) {
  browsePath.value = `${browsePath.value.replace(/\/$/, "")}/${row.name}`.replace(/^\/\//, "/");
  await loadDirs();
}

async function goParent() {
  browsePath.value = browsePath.value.replace(/\/$/, "").replace(/\/[^/]+$/, "") || "/";
  await loadDirs();
}

function selectBrowsePath() {
  rootPath.value = browsePath.value;
  browserOpen.value = false;
}

onMounted(() => {
  void load();
  timer = window.setInterval(load, 3000);
});
onUnmounted(() => window.clearInterval(timer));
</script>
