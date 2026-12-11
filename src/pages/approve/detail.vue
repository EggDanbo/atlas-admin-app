<script setup lang="ts">
import { AuthLayout } from '@/components/AuthLayout'
import { PageNavbar } from '@/components/PageNavbar'
import { getCurrentPageInfo } from '@/utils/router'
import BillDetail from '../apply/components/BillDetail.vue'
import styles from '../apply/detail.module.scss'

const id = getCurrentPageInfo().params.id || ''
</script>

<template>
  <AuthLayout>
    <view class="sp-page" :class="styles.page">
      <PageNavbar title="审批详情" />
      <BillDetail :id="id" mode="approve" />
    </view>
  </AuthLayout>
</template>
