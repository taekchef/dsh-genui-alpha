import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createUserMessage, isAgentLoopRequest } from '@deepseek-ai/dsh-llm'
import guidance from '../../SKILL.md'
import liveGuidance from './live.md'
import { capabilities, livePath } from '../shared/live.js'
import { endpoint, size, limit, valid } from '../shared/protocol.js'
import { reference } from './reference.js'
import { batchLive } from './live-batch.js'
import { mailbox } from './mailbox.js'

export const name = 'genui'
export const inject = ['systemPrompt', 'connection']

const rpcId = message => message.source?.kind === 'user' && message.source.rpcId
export function apply(ctx, config) {
  const live = capabilities(config)
  if (live.write && config.liveBatch === true) ctx.on('llm/stream',(options,next)=>{
    const stream=next()
    return options.sessionId && !options.purpose && isAgentLoopRequest(options) ? batchLive(stream) : stream
  })
  if (live.write && config.liveReference === true) ctx.inject(['skills'], inner => {
    inner.skills.register(reference())
  })
  const {id,files} = __LIVE_MANIFEST__
  const share = live.share ? '\n后续确需引用时，可给 Slider 或 Switch 加静态 share="字段名"，等用户明确确认后才可能随下一条消息附带。含 Field 的片段只在本地使用。' : ''
  // Keep the reply format beside DSH Web's own description of the surface.
  // Leave the host persona, development instructions and tools untouched.
  const web = live.write && ctx.systemPrompt.getSectionOrder('WEB_SURFACE')
  ctx.systemPrompt.section({
    name: 'genui', order: Number.isFinite(web) ? web + 1 : ctx.systemPrompt.getSectionOrder('STRUCTURED_OUTPUT'),
    interpolate: false, text: () => live.write ? liveGuidance.trim() + share : guidance.replace(/^---[\s\S]*?\n---\n/, '').trim()
  })
  ctx.connection.fetch.register({
    path: '/' + livePath + 'config', methods:['GET'], requestBody:'buffered',
    fetch: async () => Response.json({...live,id},{headers:{'Cache-Control':'no-store'}})
  })
  if (live.read) for (const file of Object.keys(files)) {
    ctx.connection.fetch.register({
      path: '/' + livePath + id + '/' + file, methods:['GET'], requestBody:'buffered',
      async fetch() {
        const data = await readFile(new URL('./live-' + file, import.meta.url))
        if (data.byteLength!==files[file].bytes || createHash('sha256').update(data).digest('base64')!==files[file].hash) {
          return new Response(null,{status:503})
        }
        const headers = {
          'Content-Type':file === 'qjs.wasm' ? 'application/wasm' : 'text/javascript',
          'Cache-Control':'private, max-age=3600, immutable',
          'X-Content-Type-Options':'nosniff',
          'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'none'"
        }
        return new Response(data, {headers})
      }
    })
  }
  const box = mailbox()
  const timer = setInterval(box.sweep, 60_000)
  timer.unref()
  ctx.on('dispose', () => { clearInterval(timer); box.close() })

  ctx.connection.fetch.register({
    path: '/api/genui/echarts.js', methods: ['GET'], requestBody: 'buffered',
    async fetch() {
      const js = await readFile(new URL('./echarts.min.js', import.meta.url))
      return new Response(js, {headers: {'Content-Type':'text/javascript', 'Cache-Control':'private, max-age=3600'}})
    }
  })
  ctx.connection.fetch.register({
    path: '/' + endpoint, methods: ['POST'], requestBody: 'buffered',
    async fetch(request) {
      if (request.headers.get('sec-fetch-site') === 'cross-site' ||
          request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
        return new Response(null, {status: 403})
      }
      const raw = await request.text()
      if (size(raw) > limit) return new Response(null, {status: 413})
      let data
      try { data = JSON.parse(raw) } catch {}
      if (!valid(data)) return new Response(null, {status: 400})
      return Response.json({ accepted: box.put(data) })
    }
  })
  ctx.on('agent/inbox/discarded', ({ agent, message }) => {
    if (rpcId(message)) box.discard(agent.id, rpcId(message))
  })
  ctx.on('agent/pre-step', async ({ agent, signal }, next) => {
    const outcome = await next()
    if (outcome.kind !== 'enter' || signal.aborted) return outcome
    const pairs = await Promise.all(outcome.messages.map(async message => {
      const id = rpcId(message)
      if (!id) return [message]
      const expected = box.expected(agent.id, id)
      const views = await box.take(agent.id, id, signal)
      if (!expected || signal.aborted) return [message]
      const payload = views?.length ? {status:'current', views}
        : {status: views ? 'no_change' : 'unavailable'}
      const text = '[GENUI_SNAPSHOT] ' + JSON.stringify(payload).replaceAll('<', '\\u003c')
      const context = createUserMessage({
        content: [{ type: 'text', text }],
        source: { kind: 'genui-context', form: 'snapshot', sections: [{ name: 'genui', text }] }
      })
      return [message, context]
    }))
    return { ...outcome, messages: pairs.flat() }
  })
}
