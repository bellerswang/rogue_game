// Exercise the exported game over HTTP using Chrome installed on GitHub runners.
import {spawn} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
const server = spawn('python3',['-m','http.server','8112','--bind','127.0.0.1','-d','../dist'])
const browser = spawn('google-chrome', ['--headless','--enable-unsafe-swiftshader','--use-angle=swiftshader',
  '--remote-debugging-port=9211','--user-data-dir='+mkdtempSync(join(tmpdir(),'lab-')),'about:blank'])
let socket
try {
  let target
  for(let i=0;i<50 && !target;i++){
    await wait(200)
    try {target=(await (await fetch('http://127.0.0.1:9211/json/list')).json()).find(t=>t.type==='page')} catch {}
  }
  socket=new WebSocket(target.webSocketDebuggerUrl)
  await new Promise(resolve=>socket.onopen=resolve)
  let seq=0
  const requests=new Map()
  const errors=[]
  let ready=false
  socket.onmessage=({data})=>{
    const m=JSON.parse(data)
    if(m.id) requests.get(m.id)?.(m.result)
    if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text)
    if(m.method==='Runtime.consoleAPICalled'){
      const line=m.params.args.map(x=>x.value).join(' ')
      if(line.includes('WILDSPLICE_READY')) ready=true
      if(line.includes('SCRIPT ERROR')) errors.push(line)
    }
  }
  const call=(method,params={})=>new Promise(resolve=>{
    requests.set(++seq,resolve)
    socket.send(JSON.stringify({id:seq,method,params}))
  })
  await call('Runtime.enable')
  await call('Page.navigate',{url:'http://127.0.0.1:8112/lab/'})
  for(let i=0;i<100 && !ready;i++) await wait(250)
  if(!ready || errors.length) throw Error('Boot failed '+JSON.stringify(errors))
  console.log('WEB_BOOT_PASS')
} finally {
  socket?.close()
  browser.kill()
  server.kill()
}
