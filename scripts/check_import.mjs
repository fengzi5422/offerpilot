import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const url=fs.readFileSync(0,'utf8').trim()
const dir=path.resolve(process.argv[2])
const tools=path.resolve(process.env.TEST_TOOLS||'../Fengzi-cloud/tools/check')
const require=createRequire(path.join(tools,'package.json'))
const {default:puppeteer}=await import(pathToFileURL(require.resolve('puppeteer-core')))
fs.mkdirSync(dir,{recursive:true})
const browser=await puppeteer.launch({
  executablePath:process.env.CHROME_BIN||tools+'/chromium',pipe:true,headless:true,timeout:45000,
  env:{PATH:process.env.PATH,LANG:'C.UTF-8',HOME:tools,LD_LIBRARY_PATH:tools+'/lib'},
  args:['--disable-background-networking','--no-proxy-server','--disable-gpu','--disable-dev-shm-usage']})
const p=await browser.newPage()
p.setDefaultTimeout(20000)
const origin=new URL(url).origin
const fonts=tools+'/node_modules/@fontsource-variable/noto-sans-sc'
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const errors=[]
const requests=[]
p.on('request',r=>{
 if(['xhr','fetch'].includes(r.resourceType())){
  if(r.url()!==origin+'/portfolio/offerpilot/api/extract')errors.push('Unexpected API request')
  requests.push(r.postData())
 }
})
p.on('pageerror',e=>errors.push(e.message))
p.on('dialog',d=>d.accept())
await p.setRequestInterception(true)
p.on('request',r=>{
 const u=new URL(r.url())
 if(u.origin!==origin)return r.abort()
 if(process.env.CANDIDATE && ['document','stylesheet','script'].includes(r.resourceType())&&!u.pathname.startsWith('/test-font/')){
   const file=({'document':'index.html','stylesheet':'trial.css','script':'trial.js'})[r.resourceType()]
   const contentType=({'document':'text/html','stylesheet':'text/css','script':'text/javascript'})[r.resourceType()]
   return r.respond({contentType,body:fs.readFileSync('dist/web/'+file)})
 }
 if(!u.pathname.startsWith('/test-font/'))return r.continue()
 const file=path.resolve(fonts,u.pathname.slice(11))
 if(!file.startsWith(fonts+'/')||!fs.existsSync(file))return r.abort()
 return r.respond({contentType:file.endsWith('css')?'text/css':'font/woff2',body:fs.readFileSync(file)})
})
async function click(sel){await p.waitForSelector(sel,{visible:true});await p.click(sel);await pause(240)}
async function nav(name){await click('nav [aria-label="'+name+'"]')}
async function shot(name,width=1440){
 await p.setViewport({width,height:width<680?890:1000})
 await pause(550)
 await p.evaluate(()=>document.fonts.ready)
 await p.evaluate(()=>window.scrollTo(0,0))
 const w=await p.evaluate(()=>document.documentElement.scrollWidth)
 console.log(name,width,w)
 await p.screenshot({path:path.join(dir,name+'.png')})
 assert.ok(w<=width+1,name+' overflow')
}
try{
 await p.goto(url,{waitUntil:'domcontentloaded'})
 await p.addStyleTag({url:origin+'/test-font/index.css'})
 await p.addStyleTag({content:'body,button,input,select,textarea,.brand small{font-family:"Noto Sans SC Variable",sans-serif!important}'})
 await p.waitForSelector('.analyze')
 await shot('compact',320)
 await shot('phone',390)
 await shot('offerpilot')
 await click('.compose-mail .actions button')
 await p.type('.compose-mail textarea','\nhr@example.org')
 async function extract(){
  const wait=p.waitForResponse(r=>r.url().endsWith('/api/extract'),{timeout:70000})
  await click('.analyze')
  const response=await wait
  const body=await response.json()
  assert.equal(response.status(),200,body.detail)
  assert.match(body.model,/sensenova/i)
  await p.waitForSelector('.verify-mail')
  assert.equal(requests.at(-1).includes('@example.org'),false)
 }
 await extract()
 assert.equal(await p.$eval('.fields input',el=>el.value),'星河科技')
 assert.equal((await p.$$('.event-edit')).length,2)
 assert.equal(await p.evaluate(()=>sessionStorage.length),0)
 await shot('offerpilot-tasks')
 await shot('review-phone',390)
 await p.setViewport({width:1440,height:1000})
 await click('.save-mail')
 await click('.open-calendar')
 await p.waitForSelector('.calendar-event')
 assert.equal((await p.$$('.calendar-event')).length,2)
 assert.match(await p.$eval('.calendar-grid',el=>el.innerText),/19:00.*21:00/)
 await shot('calendar')
 await nav('今日待办')
 assert.equal((await p.$$('.task-row')).length,2)
 await nav('收件识别')
 await click('.another')
 const file=path.join(dir,'invitation.eml')
 const body='<p>【蓝海软件】数据分析师面试邀请</p><p>面试时间：2027年4月12日 15:00至16:00。地点：上海。</p>'
 fs.writeFileSync(file,['From: test@example.org','Subject: Interview','MIME-Version: 1.0','Content-Type: multipart/mixed; boundary=part','','--part','Content-Type: text/html; charset=utf-8','Content-Transfer-Encoding: base64','',Buffer.from(body).toString('base64'),'--part','Content-Type: text/plain','Content-Disposition: attachment; filename=not-for-upload.txt','','private-attachment','--part--',''].join('\r\n'))
 await (await p.$('input[type=file]')).uploadFile(file)
 await p.waitForFunction(()=>document.querySelector('textarea').value.includes('蓝海软件'))
 assert.equal(requests.length,1)
 await extract()
 assert.equal(requests[1].includes('private-attachment'),false)
 assert.equal(await p.$eval('.fields input',el=>el.value),'蓝海软件')
 assert.equal(await p.$eval('.time-fields input',el=>el.value),'2027-04-12')
 await p.type('.fields input','集团')
 await click('.save-mail')
 await click('.success .actions .button:nth-child(2)')
 await p.waitForSelector('.task-row')
 assert.equal((await p.$$('.task-row')).length,3)
 assert.match(await p.$eval('.workspace',el=>el.innerText),/蓝海软件集团/)
 assert.equal(await p.evaluate(()=>JSON.stringify(sessionStorage).includes('面试时间：')),false)
 assert.deepEqual(errors,[])
 console.log('PASS SenseNova, paste + EML, no source retained, calendar jump, review and save')
} catch(e){
 console.error(await p.evaluate(()=>document.body.innerText.slice(0,650)),errors)
 await p.screenshot({path:path.join(dir,'error.png')})
 throw e
} finally {await browser.close()}
