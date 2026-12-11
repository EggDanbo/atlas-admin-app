<script setup lang="ts">
import type { FilterOption } from '@/components/SpFilterSelect'
import Taro from '@tarojs/taro'
import { onMounted, ref } from 'vue'
import { SpListStatus } from '@/components/SpListStatus'
import { useListPage } from '@/hooks/list'
import { apply as workflowApply, approve as workflowApprove } from '@/service/api/workflow'
import { routes } from '@/utils/router'
import ApplyBillCard from './ApplyBillCard.vue'
import styles from './BillListPanel.module.scss'

const props = withDefaults(defineProps<{
  /** apply：我的申请；approve：待我审批 */
  mode?: 'apply' | 'approve'
  /** 只取某类单据（leave = 请假），不传则全部 */
  module?: string
  /** 搜索框占位文案 */
  placeholder?: string
  /** 空态文案 */
  emptyText?: string
  /** 卡片上是否展示单据类别标签 */
  showCategory?: boolean
  /** 右下角悬浮新增按钮 */
  withFab?: boolean
  /** 页脚说明 */
  footnote?: string
}>(), {
  mode: 'apply',
  module: undefined,
  placeholder: '搜索单号或类型',
  emptyText: '没有符合条件的申请单据',
  showCategory: true,
  withFab: false,
  footnote: '数据由本地引擎生成 · 仅用于演示',
})

/** 状态筛选项：key 为空表示全部 */
const STATUS_OPTIONS: FilterOption[] = [
  { key: '', label: '全部状态' },
  { key: 'wait', label: '待审批' },
  { key: 'progressing', label: '审批中' },
  { key: 'pass', label: '已通过' },
  { key: 'back', label: '已退回' },
]

/** 单据类型：与 mock 里的 biz_category 对齐 */
const CATEGORY_OPTIONS: FilterOption[] = [
  { key: '', label: '全部类型' },
  { key: '费用', label: '费用' },
  { key: '资产', label: '资产' },
  { key: '人事', label: '人事' },
  { key: '档案', label: '档案' },
]

const activeCategory = ref('')

// 审批侧默认落在「待审批」：进来就该看见要处理的事，而不是全部单据
const DEFAULT_STATUS = props.mode === 'approve' ? 'wait' : ''
const active = ref(DEFAULT_STATUS)
const keyword = ref('')

const { list, total, loading, finished, isEmpty, queryModel, search, loadMore } = useListPage({
  api: {
    search: params => (props.mode === 'approve' ? workflowApprove.search(params) : workflowApply.search(params)),
  },
  createQueryModel: () => ({
    module: props.module,
    category: undefined as string | undefined,
    status: (DEFAULT_STATUS || undefined) as string | undefined,
    filter: undefined as string | undefined,
  }),
  idField: 'id',
  immediate: false,
})

function reload() {
  keyword.value = ''
  active.value = DEFAULT_STATUS
  activeCategory.value = ''
  queryModel.status = DEFAULT_STATUS || undefined
  queryModel.category = undefined
  queryModel.filter = undefined
  search()
}

// 首次进入由组件自己拉一次；页面级的 show / 触底再通过 expose 调用
onMounted(() => search())

defineExpose({ refresh: () => search(), loadMore })

function onStatusChange(option: FilterOption) {
  queryModel.status = option.key || undefined
  search()
}

function onCategoryChange(option: FilterOption) {
  queryModel.category = option.key || undefined
  search()
}

function onSearch() {
  queryModel.filter = keyword.value.trim() || undefined
  search()
}

function clearKeyword() {
  keyword.value = ''
  if (queryModel.filter) {
    queryModel.filter = undefined
    search()
  }
}

function handleView(item: Recordable) {
  const url = props.mode === 'approve' ? routes.approveDetail : routes.myApplyDetail
  Taro.navigateTo({ url: `${url}?id=${item.id}` })
}

function handleCreate() {
  Taro.navigateTo({ url: `${routes.apply}?type=leave` })
}
</script>

<template>
  <!-- 搜索 + 状态筛选 -->
  <view :class="styles.toolbar">
    <SpSearchBar
      v-model="keyword"
      :inset="false"
      :placeholder="placeholder"
      @confirm="onSearch"
      @clear="clearKeyword"
    />

    <view :class="styles['filter-bar']">
      <SpFilterSelect
        v-model="active"
        :options="STATUS_OPTIONS"
        @change="onStatusChange"
      />

      <SpFilterSelect
        v-model="activeCategory"
        :options="CATEGORY_OPTIONS"
        @change="onCategoryChange"
      />

      <text :class="styles['filter-count']">
        共 {{ total }} 条
      </text>
    </view>
  </view>

  <view :class="styles.list">
    <SpListStatus
      :loading="loading"
      :finished="finished || (total > 0 && list.length >= total)"
      :is-empty="isEmpty"
      :has-data="list.length > 0"
      :empty-text="emptyText"
    >
      <ApplyBillCard
        v-for="item in list"
        :key="item.id"
        :item="item"
        :show-category="showCategory"
        @view="handleView"
      />
    </SpListStatus>
  </view>

  <!-- 空态时给一个重置入口 -->
  <view v-if="!loading && !list.length" :class="styles.refresh" @click="reload">
    重置筛选
  </view>

  <view class="sp-footnote">
    <text class="sp-footnote-text">
      {{ footnote }}
    </text>
  </view>

  <!-- 悬浮新增 -->
  <view v-if="withFab" :class="styles.fab" @click="handleCreate">
    <text :class="styles['fab-plus']">
      +
    </text>
  </view>
</template>
