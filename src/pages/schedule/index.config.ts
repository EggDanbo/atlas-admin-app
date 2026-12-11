export default definePageConfig({
  navigationBarTitleText: '我的日程',
  ...(process.env.TARO_ENV === 'h5' ? { navigationStyle: 'custom' } : {}),
})
