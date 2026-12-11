export default definePageConfig({
  navigationBarTitleText: '审批详情',
  ...(process.env.TARO_ENV === 'h5' ? { navigationStyle: 'custom' } : {}),
})
