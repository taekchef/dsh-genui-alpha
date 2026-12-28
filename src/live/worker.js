import { createRuntime } from './runtime.js'

const send = message => self.postMessage(message)
let started = false, runtime
self.onmessage = async ({data}) => {
  if (runtime) return runtime.receive(data)
  if (started || data?.type !== 'boot' || !(data.wasm instanceof ArrayBuffer)) {
    send({type:'fault', code:'PROTOCOL', message:'片段启动失败，请重置后重试。'})
    return
  }
  started = true
  try {
    runtime = await createRuntime(data.wasm,send)
    send({type:'ready'})
  } catch {
    send({type:'fault', code:'HOST', message:'无法启动本地计算引擎。'})
  }
}
