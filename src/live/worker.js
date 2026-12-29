import { createRuntime } from './runtime.js'

const send = message => self.postMessage(message)
let startup
self.onmessage = async ({data}) => {
  // Messages posted after boot wait on the same initialization promise.
  // Promise reactions run in registration order, including the ready receipt.
  if (startup) return (await startup)?.receive(data)
  if (data?.type !== 'boot' || !(data.wasm instanceof ArrayBuffer)) {
    send({type:'fault', code:'PROTOCOL', message:'片段启动失败，请重置后重试。'})
    return
  }
  startup = createRuntime(data.wasm,send).then(runtime=>{
    send({type:'ready'})
    return runtime
  },()=>{
    send({type:'fault', code:'HOST', message:'无法启动本地计算引擎。'})
  })
}
