<script setup lang="ts">
const webTrial=import.meta.env.MODE==='trial'
import {computed,onMounted,onUnmounted,ref,watch} from 'vue'
import {request,errorText} from '../api'
import type {Task} from '../types'
import {kindNames,displayTime,setDisplayTimezone} from '../domain'
import {active,plan,labels,stageNames,followDraft,type Snapshot,type Brief,type Opportunity,type Bucket} from '../workspace'
import Icon from '../components/Icon.vue'
import Modal from '../components/Modal.vue'
import TaskForm from '../components/TaskForm.vue'

const emit=defineEmits<{navigate:[name:string]}>()
const data=ref<Snapshot>(),error=ref(''),loading=ref(false),busy=ref(''),editor=ref(false)
const selected=ref<Task>(),draft=ref<ReturnType<typeof followDraft>>(),undo=ref<Task>()
const query=ref(''),kind=ref(''),filter=ref('active'),date=ref(''),limit=ref(40),now=ref(new Date())
const showAll=ref(false),search=ref<HTMLInputElement>(),notice=ref('')
const model=computed(()=>plan(data.value??{tasks:[],applications:[],as_of:'',timezone:'Asia/Shanghai',review_count:0},now.value))
const zone=computed(()=>data.value?.timezone||'Asia/Shanghai')
const heading=computed(()=>new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long',timeZone:zone.value}).format(now.value))
const working=computed(()=>model.value.rows.filter(r=>active(r.task)))
const late=computed(()=>working.value.filter(r=>r.group==='overdue'||r.group==='check').length)
const peak=computed(()=>Math.max(1,...model.value.days.map(d=>d.count)))
const openApps=computed(()=>data.value?.applications.filter(a=>a.stage!=='closed')||[])
const tabs=[['active','全部待办'],['today','今天'],['late','待核对'],['priority','高优先级'],['conflict','时间冲突'],['done','已完成'],['cancelled','已取消']]
const actionGroups:Bucket[]=['live','today','overdue','check','upcoming','undated','done','cancelled']
const visible=computed(()=>{
  const words=query.value.toLowerCase().trim().split(/\s+/)
  return model.value.rows.filter(row=>{
    if(kind.value && row.task.kind!==kind.value || !words.every(w=>row.text.includes(w)))return false
    if(!active(row.task))return row.group===filter.value
    if(date.value)return row.day===date.value
    switch(filter.value){
      case 'active':return true
      case 'today':return row.day===model.value.today
      case 'late':return ['overdue','check'].includes(row.group)
      case 'uncertain':return !row.task.confirmed
      case 'priority':return row.task.priority===1
      case 'conflict':return !!row.overlap
      default:return false
    }
  }).sort((a,b)=>actionGroups.indexOf(a.group)-actionGroups.indexOf(b.group))
})
const groups=computed(()=>actionGroups.map(key=>({key,items:visible.value.slice(0,limit.value).filter(r=>r.group===key)})).filter(g=>g.items.length))
watch([query,kind,date,filter],()=>limit.value=40)
function change(value:string,day=''){filter.value=value;date.value=day}
function reset(){query.value='';kind.value='';change('active')}
function jump(day:string){reset();change('date',day)}
function clock(stamp:string){return new Intl.DateTimeFormat('zh-CN',{timeZone:zone.value,hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date(stamp))}
function dayLabel(day:string){return '日一二三四五六'[new Date(day+'T12:00:00Z').getUTCDay()]}
let generation=0
async function load(){
 const current=++generation
 loading.value=true
 try{
   const result=await request<Snapshot>('/workspace')
   if(current!==generation)return
   setDisplayTimezone(result.timezone)
   data.value=result;now.value=new Date();error.value=''
 }catch(e){if(current===generation)error.value=errorText(e)}
 finally{if(current===generation)loading.value=false}
}
async function edit(task?:Brief,app?:Opportunity){
 if(busy.value||editor.value)return
 busy.value=task?.id||'new'
 try{
   selected.value=task?await request<Task>('/tasks/'+task.id):undefined
   draft.value=app?followDraft(app,model.value.today):undefined
   editor.value=true
 }catch(e){error.value=errorText(e)}finally{busy.value=''}
}
async function close(saved=false){
 editor.value=false
 if(saved){notice.value=draft.value?'已安排跟进，已关联申请':'待办已保存';undo.value=undefined;reset()}
 await load()
}
async function action(task:Pick<Task,'id'|'title'|'version'>,name:string){
 if(busy.value)return
 if(name==='cancel'&&!confirm('取消「'+task.title+'」'+(webTrial?'':'并停止相关提醒')+'？可以在已取消中重新打开。'))return
 busy.value=task.id;notice.value='';undo.value=undefined
 try{
   const updated=await request<Task>('/tasks/'+task.id+'/'+name,'POST',{expected_version:task.version})
   if(name!=='reopen')undo.value=updated
   notice.value=({complete:'已完成',cancel:'已取消',reopen:'已重新打开'} as Record<string,string>)[name]+' · '+task.title
   await load()
 }catch(e){await load();error.value=errorText(e)}finally{busy.value=''}
}
function refresh(){if(!document.hidden&&!editor.value&&!busy.value&&!loading.value)load()}
function shortcuts(e:KeyboardEvent){
 if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!document.querySelector('[role=dialog]')&&
    !(e.target as Element)?.closest('input,select,textarea,[contenteditable]')){
   e.preventDefault();search.value?.focus()
 }
}
let timer:ReturnType<typeof setInterval>
onMounted(()=>{load();timer=setInterval(refresh,30000);document.addEventListener('visibilitychange',refresh);document.addEventListener('keydown',shortcuts)})
onUnmounted(()=>{generation++;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);document.removeEventListener('keydown',shortcuts)})
</script>
<template>
<section class="page workspace">
  <div class="page-heading">
    <div><div class="page-eyebrow"><span class="tiny-line"/>{{heading}} · {{zone}}</div><h1>今日待办</h1></div>
    <div class="desk-actions">
      <button class="button" @click="emit('navigate','inbox')"><Icon name="mail" :size="17"/>收件识别</button>
      <button class="button primary" @click="edit()"><Icon name="plus" :size="18"/>添加待办</button>
    </div>
  </div>
  <div v-if="error" class="error-box" role="alert">{{error}} {{data?'当前保留上次读取的内容。':''}} <button class="button" @click="load">重试</button></div>
  <p v-if="loading&&!data" class="loading-block"><span class="spinner"/>正在整理日程…</p>
  <template v-if="data">
    <div class="pulse">
      <div class="totals">
        <div class="desk-kicker">求职概览 <span> / </span> {{model.today.slice(0,7).replace('-',' . ')}}</div>
        <div class="numbers">
          <button @click="reset();change('today')"><strong>{{model.days[0].count}}</strong>今日安排</button>
          <button @click="reset();change('late')"><strong :class="{warm:late}">{{late}}</strong>待核对</button>
          <button @click="emit('navigate','review')"><strong :class="{warm:data.review_count}">{{data.review_count}}</strong>待确认邮件</button>
          <button @click="emit('navigate','applications')"><strong>{{openApps.length}}</strong>开放申请</button>
        </div>
      </div>
      <div class="strip">
        <div class="rail-head"><b>未来七天</b><button @click="emit('navigate','calendar')">查看日历 <Icon name="arrow" :size="14"/></button></div>
        <div class="days"><button v-for="(d,i) in model.days" :key="d.date" :aria-pressed="date===d.date" :aria-label="d.date+'，'+d.count+' 项'" @click="date===d.date?reset():jump(d.date)">
          <span>{{i===0?'今天':'周'+dayLabel(d.date)}}</span><b>{{d.date.slice(-2)}}</b>
          <span class="bar"><em :style="{height:(d.count/peak*100)+'%'}"/></span><small>{{d.count}}项</small>
        </button></div>
      </div>
    </div>
    <div class="desk-grid">
      <section class="agenda">
        <div class="desk-tools">
          <label class="search-field"><Icon name="search" :size="18"/><input ref="search" v-model="query" type="search" aria-label="搜索待办" placeholder="搜索事项、公司、岗位或地点"/><kbd>/</kbd></label>
          <select v-model="kind" aria-label="事项类型"><option value="">全部类型</option><option v-for="(label,id) in kindNames" :key="id" :value="id">{{label}}</option></select>
          <button class="icon-button" title="刷新列表" aria-label="刷新列表" :disabled="loading" @click="load"><Icon name="refresh" :size="17"/></button>
        </div>
        <div class="desk-tabs">
          <button v-for="[key,label] in tabs" :key="key" :aria-pressed="filter===key" @click="change(key)">{{label}}<span v-if="key==='conflict'&&model.overlaps.size"> · {{model.overlaps.size}}</span></button>
        </div>
        <div v-if="date||kind||query||filter==='uncertain'" class="result-note">{{filter==='uncertain'?'尚未确认时刻':date}} 匹配 {{visible.length}} 项 <button class="text-button" @click="reset">清除筛选 ×</button></div>
        <div v-if="notice" role="status" class="notice-line"><span>{{notice}}</span><button v-if="undo" class="text-button" @click="action(undo,'reopen')">重新打开</button><button aria-label="关闭提示" class="icon-button" @click="notice=''">×</button></div>
        <div v-if="!visible.length" class="empty-block">
          <Icon :name="data.tasks.length?'search':'calendar'" :size="30"/>
          <h3>{{data.tasks.length?'当前条件下没有事项':'从第一份申请开始'}}</h3>
          <p>{{data.tasks.length?'可以选择其他日期，或返回全部待办。':webTrial?'打开收件识别核对邀请，或添加一条待办。':'先添加面试和截止日期。也可以导入 .eml 邮件，不必绑定邮箱。'}}</p>
          <button v-if="data.tasks.length" class="button" @click="reset">查看全部待办</button>
          <button v-else class="button" @click="emit('navigate','applications')">去申请看板</button>
        </div>
        <div v-for="group in groups" :key="group.key" class="task-group">
          <h3 class="group-label" :class="group.key">{{labels[group.key]}} <span>{{group.items.length}}</span></h3>
          <article v-for="{task:t,app,day,overlap} in group.items" :key="t.id" class="task-row" :class="{terminal:!active(t)}">
            <button class="task-checkbox" :class="{checked:t.status==='done'}" :aria-label="(active(t)?'完成 ':'重新打开 ')+t.title" :disabled="!!busy" @click="action(t,active(t)?'complete':'reopen')">
              <Icon v-if="!active(t)" :name="t.status==='done'?'check':'refresh'" :size="14"/>
            </button>
            <button class="task-main" @click="edit(t)">
              <h4>{{t.title}} <span v-if="t.priority===1" class="priority-dot" title="高优先级"/></h4>
              <span class="task-meta"><span class="tag">{{kindNames[t.kind]}}</span><span v-if="app">{{app.company}} · {{app.position||stageNames[app.stage]}}</span><span v-if="t.location">{{t.location}}</span><span v-if="t.status==='in_progress'">进行中</span></span>
              <span v-if="overlap" class="desk-warning">{{overlap.possible?'可能与':'同时段还有'}}「{{overlap.title}}」{{overlap.possible?'冲突':''}}</span>
              <span v-if="t.preparation_total" class="preparation-meter"><progress :value="t.preparation_done" :max="t.preparation_total"/>准备 {{t.preparation_done}} / {{t.preparation_total}}</span>
            </button>
            <button class="when" :class="{late:group.key==='overdue'}" @click="edit(t)">
              <b v-if="day&&day!==model.today">{{day.slice(0,4)===model.today.slice(0,4)?day.slice(5):day}}</b>
              <b v-if="t.starts_at||t.due_at" :title="displayTime(t.starts_at||t.due_at)">{{clock((t.starts_at||t.due_at)!)}}</b>
              <small>{{!active(t)?labels[group.key]:!t.confirmed?'时间待确认':t.next_reminder_at?'已安排提醒':t.starts_at?'开始时间':'截止时间'}}</small>
            </button>
            <button v-if="active(t)" class="icon-button cancel-task" :aria-label="'取消事项 '+t.title" title="取消事项" :disabled="!!busy" @click="action(t,'cancel')"><Icon name="close" :size="16"/></button>
            <button v-else class="text-button" @click="action(t,'reopen')">恢复</button>
          </article>
        </div>
        <button v-if="visible.length>limit" class="button" @click="limit+=40">加载更多待办 · 还有 {{visible.length-limit}} 项</button>
      </section>
      <aside class="rail">
        <section class="desk-card">
          <div class="rail-head"><h2>待跟进申请</h2><span>{{model.follow.length}}</span></div>
          <p>尚未安排下一步的开放岗位</p>
          <div v-for="a in model.follow.slice(0,showAll?undefined:4)" :key="a.id" class="follow-item">
            <div><b>{{a.company}}</b><small>{{a.position||'未填岗位'}} · {{stageNames[a.stage]}}</small><small>{{displayTime(a.updated_at).split(' ')[0]}} 更新</small></div>
            <button class="button" @click="edit(undefined,a)">安排</button>
          </div>
          <p v-if="!model.follow.length" class="desk-clear">{{openApps.length?'每份开放申请都有关联待办。':'去看板记录公司和岗位，方便跟进。'}}</p>
          <button v-if="model.follow.length>4" class="text-button" @click="showAll=!showAll">{{showAll?'收起':'展开全部'}}</button>
          <button class="rail-link" @click="emit('navigate','applications')">管理申请 <Icon name="arrow" :size="16"/></button>
        </section>
        <section class="desk-card">
          <div class="rail-head"><h2>日程检查</h2><Icon name="clock" :size="18"/></div>
          <button class="rail-link" @click="reset();change('conflict')">涉及时间冲突 <b>{{model.overlaps.size}} 项</b></button>
          <button class="rail-link" @click="reset();change('uncertain')">尚未确认时刻 <b>{{working.filter(r=>!r.task.confirmed).length}} 项</b></button>
          <p>{{webTrial?'确认具体时间后可导出日历。':'只有确认具体时刻后才安排提醒。'}}上次读取 {{clock(data.as_of)}}</p>
        </section>
      </aside>
    </div>
  </template>
</section>
<Modal v-if="editor" :title="selected?'编辑待办':draft?'安排跟进':'添加一件待办'" @close="close()">
  <TaskForm :task="selected" :draft="draft" :applications="openApps" @saved="close(true)" @cancel="close()"/>
</Modal>
</template>
