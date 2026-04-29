<template>
  <AppShell>
    <div v-if="task" class="panel">
      <div class="row" style="justify-content: space-between">
        <div>
          <h2>{{ task.rootPath }}</h2>
          <p class="muted">
            状态：{{ task.status }}，计划 {{ task.plannedCount }}，成功 {{ task.successCount }}，失败 {{ task.failedCount }}，回退 {{ task.rollbackCount }}
          </p>
        </div>
        <div class="row">
          <el-button v-if="task.status === 'ready' || task.status === 'paused'" type="primary" @click="execute">执行</el-button>
          <el-button v-if="task.status === 'running'" type="warning" @click="cancel">中断</el-button>
          <el-button v-if="['paused','completed','failed'].includes(task.status)" type="danger" @click="rollback">回退</el-button>
        </div>
      </div>

      <el-tabs>
        <el-tab-pane label="重命名计划">
          <div class="row" style="margin-bottom: 12px">
            <el-button :disabled="!canEditPlan" @click="setAllEnabled(true)">全选</el-button>
            <el-button :disabled="!canEditPlan" @click="invertSelection">反选</el-button>
            <span class="muted">已选择 {{ selectedCount }} / {{ task.actions.length }}</span>
          </div>
          <el-table :data="task.actions" height="560">
            <el-table-column label="执行" width="90">
              <template #default="{ row }">
                <el-switch v-model="row.enabled" :disabled="!canEditPlan" @change="saveAction(row)" />
              </template>
            </el-table-column>
            <el-table-column prop="status" label="状态" width="140" />
            <el-table-column prop="mediaType" label="类型" width="100" />
            <el-table-column prop="srcDir" label="目录" min-width="220" />
            <el-table-column prop="oldName" label="原文件名" min-width="280" />
            <el-table-column label="新文件名" min-width="300">
              <template #default="{ row }">
                <el-input v-if="canEditPlan" v-model="row.newName" @blur="saveAction(row)" />
                <span v-else>{{ row.newName }}</span>
              </template>
            </el-table-column>
            <el-table-column label="目标路径" min-width="360">
              <template #default="{ row }">
                <el-input v-if="canEditPlan" v-model="row.newPath" @blur="saveAction(row)" />
                <span v-else>{{ row.newPath }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="reason" label="说明" min-width="220" />
            <el-table-column prop="error" label="错误" min-width="220" />
          </el-table>
        </el-tab-pane>
        <el-tab-pane label="任务日志">
          <el-table :data="logs" height="560">
            <el-table-column prop="createdAt" label="时间" width="220" />
            <el-table-column prop="level" label="级别" width="100" />
            <el-table-column prop="message" label="消息" min-width="260" />
            <el-table-column prop="context" label="上下文" min-width="420" />
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </div>
  </AppShell>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRoute } from "vue-router";
import { ElMessageBox } from "element-plus";
import { api } from "../api";
import { ElMessage } from "element-plus";
import AppShell from "../components/AppShell.vue";

const route = useRoute();
const task = ref<any>();
const logs = ref([]);
const canEditPlan = computed(() => ["ready", "paused", "failed"].includes(task.value?.status));
const selectedCount = computed(() => task.value?.actions?.filter((item: any) => item.enabled).length ?? 0);
let timer: number | undefined;

async function load() {
  task.value = (await api.get(`/tasks/${route.params.id}`)).data;
  logs.value = (await api.get(`/tasks/${route.params.id}/logs`)).data;
}
async function execute() {
  await ElMessageBox.confirm("确定执行这些重命名动作？执行前请确认重命名计划无误。", "确认执行", {
    type: "warning"
  });
  await api.post(`/tasks/${route.params.id}/execute`);
  await load();
}
async function cancel() {
  await api.post(`/tasks/${route.params.id}/cancel`);
  await load();
}
async function rollback() {
  await ElMessageBox.confirm("确定回退已成功执行的重命名？系统会按倒序尝试恢复旧文件名。", "确认回退", {
    type: "warning"
  });
  await api.post(`/tasks/${route.params.id}/rollback`);
  await load();
}

async function saveAction(row: any) {
  if (!canEditPlan.value) return;
  try {
    await api.post(`/tasks/${route.params.id}/actions/${row.id}`, {
      enabled: row.enabled,
      newName: row.newName,
      newPath: row.newPath
    });
    ElMessage.success("计划项已保存");
  } catch (err: any) {
    ElMessage.error(err.response?.data?.message || "保存计划项失败");
    await load();
  }
}

async function setAllEnabled(enabled: boolean) {
  if (!canEditPlan.value) return;
  const actions = task.value.actions.filter((item: any) => item.enabled !== enabled);
  await Promise.all(actions.map((item: any) => api.post(`/tasks/${route.params.id}/actions/${item.id}`, { enabled })));
  task.value.actions.forEach((item: any) => {
    item.enabled = enabled;
  });
  ElMessage.success(enabled ? "已全选" : "已取消选择");
}

async function invertSelection() {
  if (!canEditPlan.value) return;
  await Promise.all(task.value.actions.map((item: any) => api.post(`/tasks/${route.params.id}/actions/${item.id}`, { enabled: !item.enabled })));
  task.value.actions.forEach((item: any) => {
    item.enabled = !item.enabled;
  });
  ElMessage.success("已反选");
}

onMounted(() => {
  void load();
  timer = window.setInterval(load, 3000);
});
onUnmounted(() => window.clearInterval(timer));
</script>
