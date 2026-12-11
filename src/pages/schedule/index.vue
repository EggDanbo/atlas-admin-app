<script setup lang="ts">
import type { ScheduleItem } from '@/service/api/office'
import Taro, { useDidShow } from '@tarojs/taro'
import { computed, reactive, ref } from 'vue'
import { AuthLayout } from '@/components/AuthLayout'
import { PageNavbar } from '@/components/PageNavbar'
import { showToast } from '@/components/SpToast'
import officeApi from '@/service/api/office'
import styles from './index.module.scss'

/**
 * 我的日程
 *
 * 手机上只做三件事：看今天有什么、加一条、删掉不需要的。
 * 日期条固定未来 7 天 —— 再远就回 PC 看日历了。
 */
const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六']
const TYPES = ['会议', '出差', '培训', '其他']
const HOURS = Array.from({ length: 13 }).map((_, i) => `${String(8 + i).padStart(2, '0')}:00`)

function dateKey(offsetDays: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const days = Array.from({ length: 7 }).map((_, i) => {
  const key = dateKey(i)
  const d = new Date(`${key}T00:00:00`)
  return {
    key,
    label: i === 0 ? '今天' : i === 1 ? '明天' : `周${WEEK_LABELS[d.getDay()]}`,
    day: d.getDate(),
    month: d.getMonth() + 1,
  }
})

const activeDay = ref(days[0]!.key)
const list = ref<ScheduleItem[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  const { isSuccess, data } = await officeApi.scheduleList({ date: activeDay.value, page: 1, pagesize: 50 })
  if (isSuccess && data)
    list.value = data.list || []
  loading.value = false
}

useDidShow(() => void load())

function pickDay(key: string) {
  activeDay.value = key
  void load()
}

const dayLabel = computed(() => days.find(item => item.key === activeDay.value)?.label || '')

function clock(value: string) {
  return String(value || '').slice(11, 16)
}

function typeTone(type: string) {
  const map: Record<string, string> = { 会议: '#4f46e5', 出差: '#7c3aed', 培训: '#0d9488', 其他: '#b45309' }
  return map[type] || '#64748b'
}

/* ---------------- 新建 ---------------- */

const formVisible = ref(false)
const saving = ref(false)
const form = reactive({
  title: '',
  type: '会议',
  location: '',
  attendees: '',
  day: activeDay.value,
  start: '09:00',
  end: '10:00',
})

function openForm() {
  form.title = ''
  form.type = '会议'
  form.location = ''
  form.attendees = ''
  form.day = activeDay.value
  form.start = '09:00'
  form.end = '10:00'
  formVisible.value = true
}

async function save() {
  if (saving.value)
    return
  if (!form.title.trim()) {
    showToast('请填写日程标题')
    return
  }
  if (form.end <= form.start) {
    showToast('结束时间要晚于开始时间')
    return
  }

  saving.value = true
  const { isSuccess, message } = await officeApi.scheduleSave({
    title: form.title.trim(),
    type: form.type,
    location: form.location.trim(),
    attendees: form.attendees.trim(),
    start_time: `${form.day} ${form.start}:00`,
    end_time: `${form.day} ${form.end}:00`,
  })
  saving.value = false

  if (!isSuccess) {
    showToast(message || '保存失败')
    return
  }

  showToast('已创建')
  formVisible.value = false
  // 建在别的日期上要跟过去，否则保存完看不见
  if (form.day !== activeDay.value)
    activeDay.value = form.day
  await load()
}

async function remove(item: ScheduleItem) {
  const { confirm } = await Taro.showModal({
    title: '删除日程',
    content: `确定删除「${item.title}」吗？`,
    confirmText: '删除',
    confirmColor: '#dc2626',
  })
  if (!confirm)
    return

  const { isSuccess } = await officeApi.scheduleDelete(item.id)
  if (!isSuccess) {
    showToast('删除失败')
    return
  }
  showToast('已删除')
  await load()
}
</script>

<template>
  <AuthLayout>
    <view class="sp-page sp-page--with-fab" :class="styles.page">
      <PageNavbar title="我的日程" />

      <!-- 未来 7 天 -->
      <scroll-view scroll-x :class="styles.days" :show-scrollbar="false">
        <view
          v-for="day in days"
          :key="day.key"
          :class="[styles.day, activeDay === day.key && styles['day--active']]"
          @click="pickDay(day.key)"
        >
          <text :class="styles['day-label']">
            {{ day.label }}
          </text>
          <text :class="styles['day-num']">
            {{ day.day }}
          </text>
        </view>
      </scroll-view>

      <view :class="styles.summary">
        <text :class="styles['summary-title']">
          {{ dayLabel }}的安排
        </text>
        <text :class="styles['summary-count']">
          {{ list.length }} 项
        </text>
      </view>

      <view v-if="loading && !list.length" :class="styles.tip">
        加载中…
      </view>
      <SpEmpty v-else-if="!list.length" description="这天没有安排，点右下角新建" />
      <template v-else>
        <view v-for="item in list" :key="item.id" :class="styles.card">
          <view :class="styles.time">
            <text :class="styles['time-start']">
              {{ clock(item.start_time) }}
            </text>
            <text :class="styles['time-line']" />
            <text :class="styles['time-end']">
              {{ clock(item.end_time) }}
            </text>
          </view>

          <view :class="styles.main">
            <view :class="styles['main-head']">
              <text :class="styles.title">
                {{ item.title }}
              </text>
              <text :class="styles.type" :style="{ color: typeTone(item.type), backgroundColor: `${typeTone(item.type)}14` }">
                {{ item.type }}
              </text>
            </view>
            <view :class="styles.meta">
              <text v-if="item.location">
                {{ item.location }}
              </text>
              <text v-if="item.location && item.owner" :class="styles.dot">
                ·
              </text>
              <text v-if="item.owner">
                {{ item.owner }}
              </text>
            </view>
            <text v-if="item.attendees" :class="styles.attendees">
              {{ item.attendees }}
            </text>
          </view>

          <text :class="styles.del" @click="remove(item)">
            删除
          </text>
        </view>
      </template>

      <view :class="styles.fab" @click="openForm">
        <text :class="styles['fab-plus']">
          +
        </text>
      </view>

      <!-- 新建日程 -->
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
              新建日程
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
              <input v-model="form.title" :class="styles.input" placeholder="如：部门周例会" maxlength="30">
            </view>

            <view :class="styles['row--block']">
              <text :class="styles.label">
                类型
              </text>
              <view :class="styles.chips">
                <text
                  v-for="type in TYPES"
                  :key="type"
                  :class="[styles.chip, form.type === type && styles['chip--active']]"
                  @click="form.type = type"
                >
                  {{ type }}
                </text>
              </view>
            </view>

            <view :class="styles['row--block']">
              <text :class="styles.label">
                日期
              </text>
              <view :class="styles.chips">
                <text
                  v-for="day in days"
                  :key="day.key"
                  :class="[styles.chip, form.day === day.key && styles['chip--active']]"
                  @click="form.day = day.key"
                >
                  {{ day.label }}
                </text>
              </view>
            </view>

            <view :class="styles['row--block']">
              <text :class="styles.label">
                开始
              </text>
              <view :class="styles.chips">
                <text
                  v-for="hour in HOURS"
                  :key="hour"
                  :class="[styles.chip, form.start === hour && styles['chip--active']]"
                  @click="form.start = hour"
                >
                  {{ hour }}
                </text>
              </view>
            </view>

            <view :class="styles['row--block']">
              <text :class="styles.label">
                结束
              </text>
              <view :class="styles.chips">
                <text
                  v-for="hour in HOURS"
                  :key="hour"
                  :class="[styles.chip, form.end === hour && styles['chip--active']]"
                  @click="form.end = hour"
                >
                  {{ hour }}
                </text>
              </view>
            </view>

            <view :class="styles.row">
              <text :class="styles.label">
                地点
              </text>
              <input v-model="form.location" :class="styles.input" placeholder="如：三号会议室" maxlength="30">
            </view>

            <view :class="styles.row">
              <text :class="styles.label">
                参与人
              </text>
              <input v-model="form.attendees" :class="styles.input" placeholder="如：研发中心全员" maxlength="40">
            </view>
          </scroll-view>

          <view :class="styles['sheet-foot']">
            <view :class="[styles.save, saving && styles['save--disabled']]" @click="save">
              {{ saving ? '保存中…' : '保存' }}
            </view>
          </view>
        </view>
      </nut-popup>
    </view>
  </AuthLayout>
</template>
