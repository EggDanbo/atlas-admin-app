<script setup lang="ts">
import { useDidShow, useReachBottom } from '@tarojs/taro'
import { ref } from 'vue'
import { AuthLayout } from '@/components/AuthLayout'
import { PageNavbar } from '@/components/PageNavbar'
import BillListPanel from '../apply/components/BillListPanel.vue'
import styles from './index.module.scss'

/**
 * 待我审批
 *
 * 手机上看审批只看两件事：谁提的、要我干什么。列表按「待审批」默认筛，
 * 处理完的单据还能按状态翻回去查。
 */
const panel = ref()

useDidShow(() => panel.value?.refresh())
useReachBottom(() => panel.value?.loadMore())
</script>

<template>
  <AuthLayout>
    <view class="sp-page" :class="styles.page">
      <PageNavbar title="待我审批" />
      <BillListPanel
        ref="panel"
        mode="approve"
        placeholder="搜索单号 / 类型 / 发起人"
        empty-text="没有需要你审批的单据"
      />
    </view>
  </AuthLayout>
</template>
