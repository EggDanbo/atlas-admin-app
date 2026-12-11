export default definePageConfig({
  navigationBarTitleText: '待我审批',
  ...(process.env.TARO_ENV === 'h5' ? { navigationStyle: 'custom' } : {}),
})
