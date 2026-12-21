<script setup lang="ts">
import {ref,watch} from 'vue'
import {letter,purposes,type Opportunity} from '../workspace'
const props=defineProps<{application:Opportunity}>()
type Purpose=keyof typeof purposes
const purpose=ref<Purpose>(props.application.stage==='offer'?'offer':props.application.stage==='interview'?'arrange':'progress')
const message=ref(letter(props.application,purpose.value))
const area=ref<HTMLTextAreaElement>(),feedback=ref('')
const drafts=new Map<Purpose,string>()
watch(purpose,(next,old)=>{
 drafts.set(old,message.value)
 message.value=drafts.get(next)??letter(props.application,next)
 feedback.value=''
})
async function copy(){
 const text=message.value
 try{
  await navigator.clipboard.writeText(text)
  feedback.value='已复制，发送前请核对称呼和署名。'
 }catch{
  area.value?.focus()
  area.value?.select()
  feedback.value='已选中文字，请手动复制。'
 }
}
</script>
<template>
 <details class="board-detail-section letter">
  <summary>准备跟进消息</summary>
  <p class="field-help">根据已保存的岗位信息在本机起草，关闭详情后清空。复制前请核对实际经历，应用不会代发。</p>
  <div class="quick-dates">
   <button v-for="(label,key) in purposes" :key="key" type="button" class="button gap-filter"
     :aria-pressed="purpose===key" @click="purpose=key">{{label}}</button>
  </div>
  <textarea ref="area" v-model="message" aria-label="跟进消息草稿" rows="7" @input="feedback=''"/>
  <div class="button-row"><button class="button" type="button" :disabled="!message.trim()" @click="copy">复制草稿</button><span role="status">{{feedback}}</span></div>
 </details>
</template>
<style scoped>
summary{cursor:pointer;font-weight:600;color:var(--green)}
.letter{padding:18px 26px;border-block:1px solid var(--line)}
.letter p,.letter textarea{margin:12px 0;line-height:1.7;font-size:13px}
</style>
