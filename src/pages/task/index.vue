<script setup lang="ts">
import type { TaskItem } from '@/service/api/office'
import Taro, { useDidShow } from '@tarojs/taro'
import { computed, reactive, ref } from 'vue'
import { AuthLayout } from '@/components/AuthLayout'
import { PageNavbar } from '@/components/PageNavbar'
import { showToast } from '@/components/SpToast'
import officeApi from '@/service/api/office'
import styles from './index.module.scss'

/**
 * 任务
 *
 * 手机上不做看板拖拽 —— 屏幕太窄，横向四列看不全。
 * 改成「按状态筛 + 点卡片推进」，一步一个动作，比拖动稳。
 */
const STATUSES = ['待开始', '进行中', '待验收', '已完成']
const PRIORITIES = ['高', '中', '低']
const PEOPLE = ['陈思远', '李慧敏', '王建国', '刘晓东', '张启明']

const list = ref<TaskItem[]>([])
const loading = ref(true)
const activeStatus = ref('全部')

async function load() {
  loading.value = true
  const { isSuccess, data } = await officeApi.taskList({
    status: activeStatus.value === '全部' ? undefined : activeStatus.value,
    page: 1,
    pagesize: 50,
  })
  if (isSuccess && data)
    list.value = data.list || []
  loading.value = false
}

useDidShow(() => void load())

const counts = computed(() => {
  const base: Record<string, number> = { 全部: 0 }
  STATUSES.forEach(s => (base[s] = 0))
  list.value.forEach((item) => {
    base.全部 = (base.全部 || 0) + 1
    if (base[item.status] !== undefined)
      base[item.status] = (base[item.status] || 0) + 1
  })
  return base
})

function pickStatus(status: string) {
  activeStatus.value = status
  void load()
}

function dueText(value: string) {
  return String(value || '').slice(5, 10)
}

function isOverdue(item: TaskItem) {
  if (item.status === '已完成')
    return false
  const due = new Date(String(item.due_date || '').replace(/-/g, '/')).getTime()
  return Number.isFinite(due) && due < Date.now()
}

function priorityTone(priority: string) {
  if (priority === '高')
    return '#dc2626'
  if (priority === '中')
    return '#b45309'
  return '#64748b'
}

/* ---------------- 状态推进 ---------------- */

const actionVisible = ref(false)
const activeTask = ref<TaskItem | null>(null)

function openActions(item: TaskItem) {
  activeTask.value = item
  actionVisible.value = true
}

const nextStatus = computed(() => {
  const index = STATUSES.indexOf(String(activeTask.value?.status || ''))
  return index >= 0 && index < STATUSES.length - 1 ? STATUSES[index + 1] : ''
})

async function moveTo(status: string) {
  if (!activeTask.value)
    return
  const { isSuccess } = await officeApi.taskSave({ id: activeTask.value.id, status })
  if (!isSuccess) {
    showToast('操作失败')
    return
  }
  showToast(`已移动到「${status}」`)
  actionVisible.value = false
  await load()
}

async function removeTask() {
  if (!activeTask.value)
    return
  const target = activeTask.value
  actionVisible.value = false
  const { confirm } = await Taro.showModal({
    title: '删除任务',
    content: `确定删除「${target.title}」吗？`,
    confirmText: '删除',
    confirmColor: '#dc2626',
  })
  if (!confirm)
    return

  const { isSuccess } = await officeApi.taskDelete(target.id)
  if (!isSuccess) {
    showToast('删除失败')
    return
  }
  showToast('已删除')
  await load()
}

/* ---------------- 新建 ---------------- */

const formVisible = ref(false)
const saving = ref(false)

function dayText(offset: number) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 18:00:00`
}

const dueOptions = [
  { label: '今天', value: dayText(0) },
  { label: '明天', value: dayText(1) },
  { label: '三天后', value: dayText(3) },
  { label: '一周后', value: dayText(7) },
]

const form = reactive({
  title: '',
  assignee: PEOPLE[0],
  priority: '中',
  due: dueOptions[3]!.value,
})

function openForm() {
  form.title = ''
  form.assignee = PEOPLE[0]
  form.priority = '中'
  form.due = dueOptions[3]!.value
  formVisible.value = true
}

async function save() {
  if (saving.value)
    return
  if (!form.title.trim()) {
    showToast('请填写任务标题')
    return
  }

  saving.value = true
  const { isSuccess, message } = await officeApi.taskSave({
    title: form.title.trim(),
    assignee: form.assignee,
    priority: form.priority,
    due_date: form.due,
  })
  saving.value = false

  if (!isSuccess) {
    showToast(message || '保存失败')
    return
  }

  showToast('已创建')
  formVisible.value = false
  // 新建的落在「待开始」，筛着别的状态时要切回去才看得见
  if (activeStatus.value !== '全部' && activeStatus.value !== '待开始')
    activeStatus.value = '待开始'
  await load()
}
</script>

<template>
  <AuthLayout>
    <view class="sp-page sp-page--with-fab" :class="styles.page">
      <PageNavbar title="任务" />

      <scroll-view scroll-x :class="styles.filters" :show-scrollbar="false">
        <text
          v-for="status in ['全部', ...STATUSES]"
          :key="status"
          :class="[styles.filter, activeStatus === status && styles['filter--active']]"
          @click="pickStatus(status)"
        >
          {{ status }} {{ counts[status] ?? 0 }}
        </text>
      </scroll-view>

      <view v-if="loading && !list.length" :class="styles.tip">
        加载中…
      </view>
      <SpEmpty v-else-if="!list.length" description="这里还没有任务，点右下角新建" />
      <template v-else>
        <view v-for="item in list" :key="item.id" :class="styles.card" @click="openActions(item)">
          <view :class="styles['card-head']">
            <text :class="styles.title">
              {{ item.title }}
            </text>
            <text
              :class="styles.priority"
              :style="{ color: priorityTone(item.priority), backgroundColor: `${priorityTone(item.priority)}14` }"
            >
              {{ item.priority }}
            </text>
          </view>

          <view :class="styles.meta">
            <text :class="[styles.due, isOverdue(item) && styles['due--overdue']]">
              {{ isOverdue(item) ? '已逾期 ' : '截止 ' }}{{ dueText(item.due_date) }}
            </text>
            <text :class="styles.dot">
              ·
            </text>
            <text>{{ item.assignee }}</text>
          </view>

          <view :class="styles.progress">
            <view :class="styles['progress-bar']">
              <view :class="styles['progress-inner']" :style="{ width: `${item.progress || 0}%` }" />
            </view>
            <text :class="styles['progress-text']">
              {{ item.progress || 0 }}%
            </text>
          </view>
        </view>
      </template>

      <view :class="styles.fab" @click="openForm">
        <text :class="styles['fab-plus']">
          +
        </text>
      </view>

      <!-- 任务操作 -->
      <nut-popup
        v-model:visible="actionVisible"
        position="bottom"
        round
        :z-index="2100"
        :style="{ backgroundColor: '#fff' }"
      >
        <view :class="styles.sheet">
          <view :class="styles['sheet-head']">
            <text :class="styles['sheet-title']">
              {{ activeTask?.title }}
            </text>
            <text :class="styles['sheet-close']" @click="actionVisible = false">
              关闭
            </text>
          </view>

          <view :class="styles['sheet-body']">
            <view :class="styles['sheet-row']">
              <text :class="styles.label">
                当前状态
              </text>
              <text :class="styles.value">
                {{ activeTask?.status }}
              </text>
            </view>
            <view :class="styles['sheet-row']">
              <text :class="styles.label">
                负责人
              </text>
              <text :class="styles.value">
                {{ activeTask?.assignee }}
              </text>
            </view>

            <view :class="styles['sheet-actions']">
              <view
                v-if="nextStatus"
                :class="styles.primary"
                @click="moveTo(nextStatus)"
              >
                推进到「{{ nextStatus }}」
              </view>
              <view v-else :class="[styles.primary, styles['primary--done']]" @click="moveTo('待开始')">
                重新打开
              </view>
              <view :class="styles.danger" @click="removeTask">
                删除任务
              </view>
            </view>
          </view>
        </view>
      </nut-popup>

      <!-- 新建任务 -->
      <nut-popup
        v-model:visible="formVisible"
        position="bottom"
        round
        :z-index="2100"
        :style="{ backgroundColor: '#fff' }"
      >
        <view :class="styles.sheet">
          <view :class="styles['sheet-head']">
            <text :class="styles['sheet-title']">
              新建任务
            </text>
            <text :class="styles['sheet-close']" @click="formVisible = false">
              关闭
            </text>
          </view>

          <scroll-view scroll-y :class="styles['sheet-body']">
            <view :class="styles.row">
              <text :class="styles.label">
                标题
              </text>
              <input v-model="form.title" :class="styles.input" placeholder="如：完成 Q4 经营分析报告" maxlength="40">
            </view>

            <view :class="styles['row--block']">
              <text :class="styles.label">
                负责人
              </text>
              <view :class="styles.chips">
                <text
                  v-for="person in PEOPLE"
                  :key="person"
                  :class="[styles.chip, form.assignee === person && styles['chip--active']]"
                  @click="form.assignee = person"
                >
                  {{ person }}
                </text>
              </view>
            </view>

            <view :class="styles['row--block']">
              <text :class="styles.label">
                优先级
              </text>
              <view :class="styles.chips">
                <text
                  v-for="priority in PRIORITIES"
                  :key="priority"
                  :class="[styles.chip, form.priority === priority && styles['chip--active']]"
                  @click="form.priority = priority"
                >
                  {{ priority }}
                </text>
              </view>
            </view>

            <view :class="styles['row--block']">
              <text :class="styles.label">
                截止
              </text>
              <view :class="styles.chips">
                <text
                  v-for="option in dueOptions"
                  :key="option.label"
                  :class="[styles.chip, form.due === option.value && styles['chip--active']]"
                  @click="form.due = option.value"
                >
                  {{ option.label }}
                </text>
              </view>
            </view>
          </scroll-view>

          <view :class="styles['sheet-foot']">
            <view :class="[styles.primary, saving && styles['primary--disabled']]" @click="save">
              {{ saving ? '保存中…' : '保存' }}
            </view>
          </view>
        </view>
      </nut-popup>
    </view>
  </AuthLayout>
</template>
