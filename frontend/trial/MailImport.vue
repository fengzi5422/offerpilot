<script setup lang="ts">
import {ref,computed,onUnmounted} from 'vue'
import {kindNames} from '../src/domain'
import Icon from '../src/components/Icon.vue'
import {mask,readMail,past,recognize,type Recognition} from './mail'
import {confirmMail,errorText,volatile} from './store'
const props=defineProps<{desktop?:{
 model:string
 extract:(mail:string,signal:AbortSignal)=>Promise<Recognition>
 save:(data:Recognition)=>Promise<ReturnType<typeof confirmMail>>
}}>()
const emit=defineEmits<{navigate:[target:string,day?:string];demo:[];settings:[]}>()
const saving=ref(false)
const text=ref(''),file=ref<HTMLInputElement>(),error=ref(''),busy=ref(false),reading=ref(false)
const review=ref<Recognition>(),receipt=ref<ReturnType<typeof confirmMail>>(),status=ref('')
const sending=computed(()=>mask(text.value))
const selected=computed(()=>review.value?.events.filter(e=>e.selected).length||0)
const example='【星河科技】前端开发工程师校招通知\n\n笔试时间：2027年3月18日 19:00-21:00，平台：赛码。\n面试时间：2027年3月20日 14:30-15:30，平台：腾讯会议。请准时参加。'
let controller:AbortController|undefined
function replace(value:string){
 text.value=value;review.value=undefined;receipt.value=undefined;error.value='';status.value=''
}
function useSample(){replace(example);status.value='已填入虚构示例，可自由编辑。'}
async function upload(){
 const chosen=file.value?.files?.[0]
 if(!chosen)return
 file.value!.value=''
 reading.value=true;error.value=''
 try{
  replace(await readMail(chosen))
  status.value='已在此设备读取，请检查下方文字。未上传附件。'
 }catch(e){error.value=errorText(e)}
 finally{reading.value=false}
}
function sanitize(){
 const value=sending.value
 status.value=value===text.value?'未发现可自动隐藏的内容，仍请人工核对。':'已整理文字并隐藏常见联系方式和链接，请再次核对。'
 text.value=value
}
async function submit(){
 if(busy.value||reading.value)return
 error.value='';status.value=''
 text.value=sending.value
 if(text.value.length<10||text.value.length>6000){error.value='请保留 10 至 6000 字的招聘正文。';return}
 busy.value=true
 controller=new AbortController()
 const timeout=setTimeout(()=>controller?.abort(),65000)
 try{
  review.value=await (props.desktop?.extract||recognize)(text.value,controller.signal)
  window.scrollTo(0,0)
 }catch(e){error.value=controller.signal.aborted?'已停止等待，正文仍在本页。':e instanceof TypeError?'网络连接失败，请稍后重试。':errorText(e)}
 finally{busy.value=false;clearTimeout(timeout)}
}
onUnmounted(()=>controller?.abort())
async function save(){
 if(!review.value||saving.value)return
 saving.value=true
 try{
  receipt.value=props.desktop?await props.desktop.save(review.value):confirmMail(review.value)
  text.value='';review.value=undefined;error.value=''
  window.scrollTo(0,0)
 }catch(e){error.value=errorText(e)}finally{saving.value=false}
}
</script>
<template>
<section class="page ingest">
 <div class="page-heading">
  <div><div class="page-eyebrow"><span class="tiny-line"/>{{desktop?(desktop.model||'尚未配置模型'):'SenseNova'}} · 招聘邮件</div>
   <h1>{{receipt?'已加入日程':review?'核对识别结果':'从邮件安排求职日程'}}</h1>
  </div>
  <button v-if="review" :disabled="saving" class="button" @click="replace(text)">返回编辑正文</button>
  <button v-else-if="desktop&&!receipt" :disabled="busy" class="button model-setup" @click="emit('settings')"><Icon name="settings" :size="16"/>模型设置</button>
  <button v-else-if="!receipt" class="text-button demo-trigger"  :disabled="busy||reading" @click="emit('demo')">小红书案例 <Icon name="arrow" :size="16"/></button>
 </div>
 <ol class="progress-line">
  <li v-for="(label,i) in ['导入邮件','核对事项','保存日程']" :key="label" :class="{on:i<=(receipt?2:review?1:0)}"><span>{{i+1}}</span>{{label}}</li>
 </ol>
 <div v-if="receipt" class="sheet success" role="status">
  <Icon name="check" :size="42"/>
  <h2>{{receipt.company}} · 已创建 {{receipt.count}} 条待办</h2>
  <p>已关联申请并写入工作台日历，最早的事项在 {{receipt.day}}。可在事件日历导出 ICS。</p>
  <p v-if="!desktop&&volatile">浏览器存储不可用，刷新前请导出。</p>
  <div class="actions">
   <button class="button primary open-calendar" @click="emit('navigate','calendar',receipt.day)">查看事件日历</button>
   <button class="button" @click="emit('navigate','tasks')">查看待办</button>
   <button class="text-button another" @click="replace('')">继续导入</button>
  </div>
 </div>
 <form v-else-if="review" class="verify-mail" @submit.prevent="save">
  <div class="sheet">
   <div class="fields">
    <label>公司<input v-model="review.company" required placeholder="请补充公司名称" maxlength="100"/></label>
    <label>岗位<input v-model="review.position" placeholder="邮件未注明，可补充" maxlength="100"/></label>
   </div>
   <p>请对照原文核对年份、时区、改期和取消信息。下方按北京时间保存，其他时区请手动换算。</p>
   <details><summary>查看提交的正文</summary><pre>{{text}}</pre></details>
  </div>
  <article v-for="(e,i) in review.events" :key="i" class="sheet event-edit" :class="{picked:e.selected}">
   <div class="pick-line"><label><input v-model="e.selected" type="checkbox"/> {{i+1}} · {{kindNames[e.kind]}}</label>
    <span v-if="e.optional">同类任选一场</span><span v-if="past(e)">时间已过</span><span v-if="!e.date||!e.start">时间待补充</span>
   </div>
   <blockquote>{{e.quote}}</blockquote>
   <div class="fields">
    <label>事项类型<select v-model="e.kind"><option v-for="(name,key) in kindNames" :key="key" :value="key">{{name}}</option></select></label>
    <label>地点或平台<input v-model="e.location" maxlength="100" placeholder="可留空"/></label>
   </div>
   <div class="fields time-fields">
    <label>日期<input v-model="e.date" type="date" min="1900-01-01" max="9999-12-31" :required="e.selected"/></label>
    <label>{{['interview','written_exam','assessment'].includes(e.kind)?'开始时间':'截止时间'}}<input v-model="e.start" type="time" :required="e.selected"/></label>
    <label v-if="['interview','written_exam','assessment'].includes(e.kind)">结束时间（可选）<input v-model="e.end" type="time"/></label>
   </div>
  </article>
  <div class="sheet">
   <p>只保存勾选的事项。{{desktop?'按本机设置安排提醒，不会报名或发送邮件。':'不会报名、发送邮件或开启系统提醒。'}}</p>
   <p v-if="error" class="error-box" role="alert">{{error}}</p>
   <div class="actions"><button type="submit" class="button primary save-mail" :disabled="!selected||saving">确认并生成 {{selected}} 条待办与日程</button>
    <button type="button" class="text-button" @click="replace('')">放弃本次识别</button></div>
  </div>
 </form>
 <div v-else class="import-grid">
  <div class="sheet compose-mail">
   <div class="actions"><h2>招聘通知</h2><button class="text-button" :disabled="busy||reading" @click="useSample">填入示例</button>
    <button class="text-button" :disabled="busy||reading||!text" @click="replace('')">清空</button>
   </div>
   <textarea v-model="text" aria-label="邮件正文" :disabled="busy||reading" rows="9" placeholder="粘贴邮件主题和正文，保留公司、岗位、日期及场次说明。也可以从下方选择邮件文件。" @input="error='';status=''" spellcheck="false" autocomplete="off"/>
   <div class="actions file-line">
    <input ref="file" hidden type="file" accept=".eml,.txt,message/rfc822,text/plain" @change="upload"/>
    <button class="button upload" :disabled="busy||reading" @click="file?.click()"><Icon name="upload" :size="16"/>{{reading?'正在读取':'上传邮件文件'}}</button>
    <small>EML / TXT · ≤ 2 MB</small><small :class="{over:text.length>6000}">{{text.length}} / 6000</small>
   </div>
   <p v-if="status" role="status">{{status}}</p>
   <div v-if="desktop" class="notice-mail">
    <b>{{desktop.model?'使用自己的模型':'先连接模型'}}</b>　{{desktop.model?'点击识别后，已整理的文字会发往你设置的 API，请先检查隐私信息。文件和附件留在本机。':'点击模型设置，填写兼容 OpenAI 的服务地址、模型名和 API Key 并启用。也可以在收件识别中使用离线规则。'}}
   </div>
   <div v-else class="notice-mail"><b>发送前请脱敏</b>　当前是 HTTP。请删除姓名、证件号、密码和私人链接。点击识别会将文字发送至服务器和 SenseNova。原文件和附件留在本地。</div>
   <details v-if="text"><summary>预览将发送的文字</summary><pre>{{sending}}</pre></details>
   <p v-if="error" class="error-box" role="alert">{{error}}</p>
   <div class="actions submit-line">
    <button v-if="desktop&&!desktop.model" class="button primary" @click="emit('settings')">配置我的模型</button>
    <button v-else class="button primary analyze"  :disabled="busy||reading||!text.trim()" @click="submit"><Icon v-if="!busy" name="mail" :size="18"/><span v-else class="spinner"/>{{busy?'正在识别…':desktop?'开始识别':'用 SenseNova 识别'}}</button>
    <button v-if="busy" class="text-button" @click="controller?.abort()">停止等待</button>
    <button v-else class="text-button" :disabled="!text||reading" @click="sanitize">辅助脱敏</button>
   </div>
  </div>
  <aside>
   <section class="tip">
    <Icon name="calendar" :size="28"/><h2>一封邮件，多条日程</h2>
    <p>笔试、面试和回复截止时间分别列出，每项都附原文，方便逐条核对。</p>
    <div class="tip-row"><b>公司与岗位</b><span>关联申请看板</span></div>
    <div class="tip-row"><b>任选场次</b><span>由你勾选</span></div>
    <div class="tip-row"><b>日期不完整</b><span>等你补充</span></div>
   </section>
   <section class="sheet explain"><h2>确认后会发生什么？</h2>
    <p>保存后，待办和事件日历会同步更新。可以导出 ICS 到常用日历。</p>
    <p v-if="desktop">本页不保留邮件原文。确认后的事项保存在本机，可在设置中备份。</p>
    <p v-else>应用不保存邮件原文。已确认的记录只在当前标签页保留。</p>
    <button class="text-button" @click="emit('navigate','tasks')">手动管理待办 <Icon name="arrow" :size="15"/></button>
   </section>
  </aside>
 </div>
</section>
</template>
<style scoped>
.ingest{width:100%;max-width:1260px}
.ingest h2{font-size:18px;margin:0;line-height:1.45}
.ingest p,.ingest summary,.notice-mail,.ingest blockquote{font-size:14px;line-height:1.75;margin:12px 0;overflow-wrap:anywhere}
.ingest p,.ingest small{color:#526b64}.ingest .error-box,.ingest .over{color:#a23d1f}
.ingest .page-heading{align-items:end;gap:10px;flex-wrap:wrap}
.progress-line{padding:0;display:flex;gap:12px;margin:0 0 22px;color:#627970;font-size:13px}
.progress-line li{display:flex;align-items:center;gap:7px}
.progress-line li+li:before{content:'';background:#c8d6d1;height:1px;width:40px}
.progress-line span{background:#e2ebe6;border-radius:50%;width:24px;line-height:24px;text-align:center}
.progress-line .on{color:var(--green);font-weight:bold}.on span{background:#135748;color:white}
.import-grid{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(285px,1fr);align-items:start;gap:20px}
.sheet,.tip{border:1px solid var(--line);background:white;border-radius:18px;padding:clamp(18px,2vw,28px);min-width:0}
.actions,.pick-line,.tip-row,.pick-line label{display:flex;flex-wrap:wrap;align-items:center;gap:14px}
.actions h2{margin-right:auto}.file-line small:last-child{margin-left:auto}
.ingest textarea{border-radius:12px;margin:16px 0 10px;line-height:1.8;min-height:190px;resize:vertical;font-size:15px;width:100%;padding:15px}
.ingest [hidden]{display:none}.tip{background:linear-gradient(125deg,#103f38,#206652);color:#b5eac6;border:0}
.tip h2{color:white;margin-top:16px;font-size:21px}.tip p{color:#d2e7df;margin:12px 0 22px}
.tip-row{padding:13px 0;border-top:1px solid #ffffff35;justify-content:space-between;font-size:13px}.tip-row b{color:white}
.explain{margin-top:18px}.notice-mail,.ingest blockquote{padding:13px 16px;background:#f0f6f1;border-radius:10px;color:#39594d}
.notice-mail{font-size:13px;margin:18px 0;background:#fff7eb;color:#734a24}
.ingest summary{color:var(--green);cursor:pointer}.ingest pre{font-size:14px;line-height:1.75;font-family:inherit;overflow-wrap:anywhere;white-space:pre-wrap;max-height:260px;overflow:auto}
.submit-line{margin-top:16px}.primary{min-height:44px}
.verify-mail{display:grid;gap:16px;max-width:920px}
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.fields label{display:grid;gap:7px;min-width:0;color:#36564d;font-size:13px}
.fields input,.fields select{min-width:0;width:100%;font-size:15px}
.time-fields{grid-template-columns:repeat(3,minmax(0,1fr));margin-top:16px}
.pick-line label{flex-direction:row;gap:9px;font-size:17px;cursor:pointer;font-weight:650}
.pick-line input{margin:0;width:18px;height:18px;min-height:0;accent-color:var(--green)}
.pick-line span{font-size:12px;color:#8f401b;background:#fff4e6;padding:5px 9px;border-radius:8px}
.picked{border-color:#529782}.success{overflow-wrap:anywhere}.success svg{color:var(--green)}
@media(max-width:990px){.import-grid{grid-template-columns:1fr}}
@media(max-width:650px){
 .ingest .page-heading{flex-direction:row;align-items:center}
 .progress-line{font-size:12px;gap:7px}.progress-line li{gap:4px}.progress-line li+li:before{width:12px}
 .sheet,.tip{padding:16px}.actions{gap:10px}.file-line small{font-size:11px}
 .ingest .actions .button{font-size:13px;padding:9px 12px}.fields,.time-fields{grid-template-columns:1fr}
 .ingest textarea{min-height:145px;height:178px}.file-line small:last-child{margin-left:0}
}
</style>
