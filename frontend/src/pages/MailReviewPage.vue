<script setup lang="ts">
import {onMounted,ref} from 'vue'
import MailImport from '../../trial/MailImport.vue'
import {prepare,selectDefaults,type Recognition} from '../../trial/mail'
import AISettings from '../components/AISettings.vue'
import Modal from '../components/Modal.vue'
import {request,errorText} from '../api'
import type {AISettings as Config} from '../integrations'

const emit=defineEmits<{navigate:[page:string,day?:string]}>()
const config=ref<Config>(),editing=ref(false),failure=ref('')
async function refresh(){
 try{config.value=await request<Config>('/integrations/ai');failure.value=''}
 catch(e){failure.value=errorText(e)}
}
async function extract(mail:string,signal:AbortSignal){
 if(!config.value?.enabled)throw new Error('请先配置并启用自己的模型。')
 const answer=await request('/mail-review/extract','POST',{mail,version:config.value.version},undefined,false,signal)
 return selectDefaults(answer.result)
}
async function save(review:Recognition){
 const {company,position,tasks,day}=prepare(review)
 const saved=await request('/mail-review/confirm','POST',{company,position,tasks:tasks.map(({source,...task})=>task)})
 return {...saved,day}
}
onMounted(refresh)
</script>
<template>
 <p v-if="failure" role="alert" class="error-box">{{failure}}</p>
 <MailImport :desktop="{extract,save,model:config?.enabled?config.model:''}" @settings="editing=true"
  @navigate="(page,day)=>emit('navigate',page,day)"/>
 <Modal v-if="editing" title="我的模型 API" wide @close="editing=false;refresh()">
  <div class="form-body"><AISettings @changed="refresh"/><button class="button" @click="editing=false;refresh()">返回邮件识别</button></div>
 </Modal>
</template>
