<script setup lang="ts">
import {ref} from 'vue'
import {snapshot,errorText} from './store'
import {exportCalendar} from './ics'
const message=ref('')
function download(){
 try{
  const file=new Blob([exportCalendar(snapshot().tasks)],{type:'text/calendar;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file);a.download='OfferPilot.ics';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  message.value='已生成日历文件。导入前请核对时间。'
 }catch(e){message.value=errorText(e)}
}
</script>
<template><details class="advanced"><summary>导出到其他日历（ICS）</summary>
<p class="field-help">导出所有周内有具体时间的未完成事项，只包含标题与时间。不会同步或发送提醒。</p>
<button class="button" @click="download">下载 ICS 日历</button><p role="status">{{message}}</p></details></template>
