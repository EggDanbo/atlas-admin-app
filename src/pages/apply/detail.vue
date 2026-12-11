<script setup lang="ts">
import { AuthLayout } from '@/components/AuthLayout'
import { PageNavbar } from '@/components/PageNavbar'
import { getCurrentPageInfo } from '@/utils/router'
import BillDetail from './components/BillDetail.vue'
import styles from './detail.module.scss'

const id = getCurrentPageInfo().params.id || ''
</script>

<template>
  <AuthLayout>
    <view class="sp-page" :class="styles.page">
      <PageNavbar title="申请详情" />
      <BillDetail :id="id" mode="apply" />
    </view>
  </AuthLayout>
</template>
