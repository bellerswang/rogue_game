// Verify the exported game starts in a real Chromium browser.
import {spawn} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
const profile=mkdtempSync(join(tmpdir(),'wildsplice-chrome-'))
const server=spawn('python3',['-m','http.server','8112','--bind','127.0.0.1','-d','../dist'])
const browser=spawn('google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage',
  '--enable-unsafe-swiftshader','--use-angle=swiftshader','--remote-debugging-port=0',
  '--user-data-dir='+profile,'about:blank'])
let diagnostics='', failure='', socket
browser.stderr.on('data',b=>{diagnostics=(diagnostics+b).slice(-4000)})
browser.on('error',e=>{failure=String(e)})
browser.on('exit',code=>{if(code!==null)failure='Chrome exited '+code})
try {
  const portFile=join(profile,'DevToolsActivePort')
  for(let i=0;i<100 && !existsSync(portFile) && !failure;i++) await wait(150)
  if(!existsSync(portFile))throw Error('Chrome debugging unavailable '+failure+' '+diagnostics)
  const port=readFileSync(portFile,'utf8').split('\n')[0].trim()
  let target
  for(let i=0;i<50 && !target;i++){
    try {target=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page')} catch {}
    if(!target)await wait(150)
  }
  if(!target?.webSocketDebuggerUrl)throw Error('Chrome page unavailable '+diagnostics)
  socket=new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject})
  let seq=0, ready=false
  const requests=new Map(), errors=[]
  socket.onmessage=({data})=>{
    const m=JSON.parse(data)
    if(m.id)requests.get(m.id)?.(m.result)
    if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text)
    if(m.method==='Runtime.consoleAPICalled'){
      const line=m.params.args.map(x=>x.value).join(' ')
      if(line.includes('WILDSPLICE_READY'))ready=true
      if(line.includes('SCRIPT ERROR'))errors.push(line)
    }
  }
  const call=(method,params={})=>new Promise(resolve=>{
    requests.set(++seq,resolve)
    socket.send(JSON.stringify({id:seq,method,params}))
  })
  await call('Runtime.enable')
  await call('Page.navigate',{url:'http://127.0.0.1:8112/lab/'})
  for(let i=0;i<100 && !ready && !errors.length;i++)await wait(250)
  if(!ready || errors.length)throw Error('Boot failed '+JSON.stringify(errors))
  console.log('WEB_BOOT_PASS')
} finally {
  socket?.close()
  browser.kill()
  server.kill()
  try{rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100})}catch{}
}
