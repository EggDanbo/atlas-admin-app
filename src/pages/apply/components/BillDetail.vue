<script setup lang="ts">
import Taro, { useDidShow } from '@tarojs/taro'
import { computed, onMounted, ref } from 'vue'
import { showToast } from '@/components/SpToast'
import { apply as workflowApply, approve as workflowApprove } from '@/service/api/workflow'
import { safeBack } from '@/utils/auth'
import styles from './BillDetail.module.scss'

/**
 * 单据详情（申请视角 / 审批视角）
 *
 * 两个入口看的是同一张单子，差别只在底部动作：
 * 申请人能撤回，审批人能同意或退回。放一个组件里，流程时间轴与字段只有一份，
 * 不会出现「详情页改了、审批页没跟上」。
 */
const props = withDefaults(defineProps<{
  id: string
  /** apply：我的申请；approve：待我审批 */
  mode?: 'apply' | 'approve'
}>(), {
  mode: 'apply',
})

const detail = ref<Recordable | null>(null)
const loading = ref(true)

/** 防止 mounted 与 didShow 同时触发时打两次接口 */
let inFlight = false

async function load() {
  if (!props.id) {
    loading.value = false
    return
  }
  if (inFlight)
    return
  inFlight = true
  loading.value = true
  const { isSuccess, data } = props.mode === 'approve'
    ? await workflowApprove.get(props.id)
    : await workflowApply.get(props.id)
  if (isSuccess && data)
    detail.value = data
  loading.value = false
  inFlight = false
}

// 子组件里的 useDidShow 在直接打开链接时可能赶不上首次 onShow，首屏自己拉一次
onMounted(() => void load())
useDidShow(() => void load())

const steps = computed<Recordable[]>(() => detail.value?.steps || [])

const pending = computed(() => !!detail.value && ['待审批', '审批中'].includes(String(detail.value.status)))

const canRevoke = computed(() => props.mode === 'apply' && pending.value)

function tone(status: string) {
  if (status === '待审批')
    return 'wait'
  if (status === '审批中')
    return 'progressing'
  if (status === '已通过')
    return 'pass'
  if (status === '已退回')
    return 'back'
  return 'muted'
}

const infoRows = computed(() => {
  const d = detail.value
  if (!d)
    return []
  return [
    { label: '单据类型', value: d.biz_title },
    { label: '单据编号', value: d.biz_no },
    { label: '发起人', value: d.user_name },
    { label: '所属部门', value: d.team_name },
    { label: '发起时间', value: d.ctime },
    { label: '最近更新', value: d.utime || '—' },
  ]
})

function handleRevoke() {
  Taro.showModal({
    title: '撤回申请',
    content: '撤回后该单据不再流转，如需继续办理要重新发起。',
    confirmText: '确认撤回',
    confirmColor: '#dc2626',
  }).then(async (res) => {
    if (!res.confirm)
      return
    const { isSuccess, message } = await workflowApply.revoke(props.id)
    showToast(isSuccess ? '已撤回' : (message || '撤回失败'))
    if (isSuccess) {
      await load()
      setTimeout(safeBack, 800)
    }
  })
}

/* ---------------- 补充退回原因 ---------------- */

/** 一键补原因用的默认文案：按类别给一条能直接用的 */
const DEFAULT_REASONS: Record<string, string> = {
  费用: '发票缺失或金额与附件不符，请补充凭证后重新提交',
  资产: '领用部门与资产编号填写不完整，请补齐后重新提交',
  人事: '请假天数与排班冲突，请调整后重新提交',
  档案: '借阅用途与归还日期未填写，请补充后重新提交',
}

const reasonVisible = ref(false)
const reasonDraft = ref('')
const reasonSaving = ref(false)

/** 只有审批人能补：申请人不能替审批人写原因 */
const canSupplement = computed(() => props.mode === 'approve'
  && detail.value?.status === '已退回'
  && !detail.value?.reject_reason)

/** 快捷短语：已在里面就视为选中，不重复追加 */
function applyReasonPreset(text: string) {
  reasonDraft.value = reasonDraft.value.includes(text) ? reasonDraft.value : `${reasonDraft.value}${reasonDraft.value ? '；' : ''}${text}`
}

function openReasonSheet() {
  reasonDraft.value = DEFAULT_REASONS[String(detail.value?.biz_category)] || '资料不完整，请补充后重新提交'
  reasonVisible.value = true
}

async function saveReason() {
  if (reasonSaving.value)
    return
  if (!reasonDraft.value.trim()) {
    showToast('请填写退回原因')
    return
  }

  reasonSaving.value = true
  const { isSuccess, message } = await workflowApprove.supplement({
    id: props.id,
    remark: reasonDraft.value.trim(),
  })
  reasonSaving.value = false

  if (!isSuccess) {
    showToast(message || '保存失败')
    return
  }

  reasonVisible.value = false
  showToast('已补充退回原因')
  await load()
}

/* ---------------- 审批动作 ---------------- */

/** 常用退回原因：手机上打字慢，点一下再补两句更快 */
const REJECT_PRESETS = ['发票缺失', '金额与附件不符', '审批附件不全', '不符合报销制度']

const sheetVisible = ref(false)
const sheetAction = ref<'pass' | 'back'>('pass')
const remark = ref('')
const submitting = ref(false)

function applyPreset(text: string) {
  remark.value = remark.value.includes(text) ? remark.value : `${remark.value}${remark.value ? '；' : ''}${text}`
}

function openSheet(action: 'pass' | 'back') {
  sheetAction.value = action
  remark.value = ''
  sheetVisible.value = true
}

const sheetTitle = computed(() => (sheetAction.value === 'pass' ? '同意审批' : '退回修改'))

async function submit() {
  if (submitting.value)
    return
  // 退回必须说明原因，否则申请人不知道改什么
  if (sheetAction.value === 'back' && !remark.value.trim()) {
    showToast('退回请填写原因')
    return
  }

  submitting.value = true
  const { isSuccess, message } = await workflowApprove.process({
    id: props.id,
    action: sheetAction.value,
    remark: remark.value.trim(),
  })
  submitting.value = false

  if (!isSuccess) {
    showToast(message || '处理失败')
    return
  }

  sheetVisible.value = false
  showToast(sheetAction.value === 'pass' ? '已同意' : '已退回')
  await load()
  setTimeout(safeBack, 800)
}
</script>

<template>
  <view :class="styles.body">
    <view v-if="loading" :class="styles.tip">
      加载中…
    </view>

    <SpEmpty v-else-if="!detail" description="单据不存在或已被删除" />

    <template v-else>
      <!-- 概览 -->
      <view :class="styles.hero">
        <view :class="styles['hero-top']">
          <text :class="styles['hero-cat']">
            {{ detail.biz_category }}
          </text>
          <text :class="[styles['hero-status'], styles[`hero-status--${tone(detail.status)}`]]">
            {{ detail.status }}
          </text>
        </view>
        <text :class="styles['hero-title']">
          {{ detail.biz_title }}
        </text>
        <text :class="styles['hero-no']">
          {{ detail.biz_no }}
        </text>
      </view>

      <!-- 基本信息 -->
      <SpCard title="基本信息" variant="detail">
        <SpKvRow
          v-for="row in infoRows"
          :key="row.label"
          :label="row.label"
          :value="row.value"
        />
      </SpCard>

      <!-- 退回原因：被退回的单据单独拎出来，不埋在流程节点里 -->
      <view v-if="detail.status === '已退回'" :class="styles.reject">
        <view :class="styles['reject-head']">
          <text :class="styles['reject-title']">
            退回原因
          </text>
          <text :class="styles['reject-meta']">
            {{ detail.reject_by ? `${detail.reject_by} · ${detail.reject_time || '—'}` : '未记录处理人' }}
          </text>
        </view>
        <view :class="styles['reject-body']">
          <text :class="[styles['reject-text'], !detail.reject_reason && styles['reject-text--empty']]">
            {{ detail.reject_reason || '未填写' }}
          </text>
          <text v-if="canSupplement" :class="styles['reject-fill']" @click="openReasonSheet">
            一键补原因
          </text>
        </view>
      </view>

      <!-- 审批流程 -->
      <SpCard title="审批流程" :hint="detail.status" variant="detail">
        <view
          v-for="(step, index) in steps"
          :key="step.name"
          :class="[styles.step, index === steps.length - 1 && styles['step--last']]"
        >
          <view :class="styles['step-rail']">
            <view :class="[styles.dot, styles[`dot--${step.state}`]]" />
            <view v-if="index !== steps.length - 1" :class="styles.line" />
          </view>
          <view :class="styles['step-body']">
            <view :class="styles['step-head']">
              <text :class="[styles['step-name'], step.state === 'pending' && styles['step-name--muted']]">
                {{ step.name }}
              </text>
              <text :class="styles['step-time']">
                {{ step.time }}
              </text>
            </view>
            <text v-if="step.handler" :class="styles['step-handler']">
              {{ step.handler }}
            </text>
            <text
              v-if="step.remark && step.remark !== detail.reject_reason"
              :class="[styles['step-remark'], step.state === 'error' && styles['step-remark--error']]"
            >
              {{ step.remark }}
            </text>
          </view>
        </view>
      </SpCard>

      <!-- 申请人：撤回 -->
      <view v-if="canRevoke" :class="styles.actions">
        <view :class="styles.revoke" @click="handleRevoke">
          撤回申请
        </view>
        <text :class="styles['actions-hint']">
          仅「待审批 / 审批中」的单据可撤回
        </text>
      </view>

      <!-- 审批人：已处理提示 -->
      <view v-if="mode === 'approve' && !pending" :class="styles['done-hint']">
        该单据已处理：{{ detail.status }}
      </view>

      <view class="sp-footnote">
        <text class="sp-footnote-text">
          数据由本地引擎生成 · 仅用于演示
        </text>
      </view>

      <view v-if="mode === 'approve' && pending" :style="{ height: '150px' }" />

      <!-- 审批人：同意 / 退回 -->
      <view v-if="mode === 'approve' && pending" :class="styles['approve-bar']">
        <view :class="[styles['approve-btn'], styles['approve-btn--back']]" @click="openSheet('back')">
          退回
        </view>
        <view :class="[styles['approve-btn'], styles['approve-btn--pass']]" @click="openSheet('pass')">
          同意
        </view>
      </view>

      <nut-popup
        v-model:visible="reasonVisible"
        position="bottom"
        round
        :z-index="2100"
        :style="{ backgroundColor: '#fff' }"
      >
        <view :class="styles.sheet">
          <view :class="styles['sheet-head']">
            <text :class="styles['sheet-title']">
              补充退回原因
            </text>
            <text :class="styles['sheet-close']" @click="reasonVisible = false">
              关闭
            </text>
          </view>

          <view :class="styles['sheet-body']">
            <text :class="styles['sheet-label']">
              退回原因（会推送给申请人）
            </text>

            <view :class="styles.presets">
              <text
                v-for="preset in REJECT_PRESETS"
                :key="preset"
                :class="[styles.preset, reasonDraft.includes(preset) && styles['preset--active']]"
                @click="applyReasonPreset(preset)"
              >
                {{ preset }}
              </text>
            </view>

            <view :class="styles['sheet-input']">
              <nut-textarea
                v-model="reasonDraft"
                text-align="left"
                :rows="5"
                :max-length="100"
                placeholder="请说明退回原因，申请人会看到"
              />
            </view>
          </view>

          <view :class="styles['sheet-foot']">
            <view
              :class="[styles['sheet-submit'], styles['sheet-submit--back'], reasonSaving && styles['sheet-submit--disabled']]"
              @click="saveReason"
            >
              {{ reasonSaving ? '保存中…' : '保存原因' }}
            </view>
          </view>
        </view>
      </nut-popup>

      <nut-popup
        v-model:visible="sheetVisible"
        position="bottom"
        round
        :z-index="2100"
        :style="{ backgroundColor: '#fff' }"
      >
        <view :class="styles.sheet">
          <view :class="styles['sheet-head']">
            <text :class="styles['sheet-title']">
              {{ sheetTitle }}
            </text>
            <text :class="styles['sheet-close']" @click="sheetVisible = false">
              关闭
            </text>
          </view>

          <view :class="styles['sheet-body']">
            <text :class="styles['sheet-label']">
              {{ sheetAction === 'back' ? '退回原因（必填）' : '审批意见（选填）' }}
            </text>

            <view v-if="sheetAction === 'back'" :class="styles.presets">
              <text
                v-for="preset in REJECT_PRESETS"
                :key="preset"
                :class="[styles.preset, remark.includes(preset) && styles['preset--active']]"
                @click="applyPreset(preset)"
              >
                {{ preset }}
              </text>
            </view>
            <view :class="styles['sheet-input']">
              <nut-textarea
                v-model="remark"
                text-align="left"
                :rows="5"
                :max-length="100"
                :placeholder="sheetAction === 'back' ? '请说明需要修改的地方' : '如：情况属实，同意'"
              />
            </view>
          </view>

          <view :class="styles['sheet-foot']">
            <view
              :class="[styles['sheet-submit'], styles[`sheet-submit--${sheetAction}`], submitting && styles['sheet-submit--disabled']]"
              @click="submit"
            >
              {{ submitting ? '提交中…' : (sheetAction === 'pass' ? '确认同意' : '确认退回') }}
            </view>
          </view>
        </view>
      </nut-popup>
    </template>
  </view>
</template>
