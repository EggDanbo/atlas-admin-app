export default definePageConfig({
  navigationBarTitleText: '任务',
  ...(process.env.TARO_ENV === 'h5' ? { navigationStyle: 'custom' } : {}),
})
