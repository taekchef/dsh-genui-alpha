import { readFile } from 'node:fs/promises'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import guidance from '../../SKILL.md'
import { endpoint, size, limit, valid } from '../shared/protocol.js'
import { mailbox } from './mailbox.js'

export const name = 'genui'
export const inject = ['systemPrompt', 'connection']

const rpcId = message => message.source?.kind === 'user' && message.source.rpcId
export function apply(ctx) {
  ctx.systemPrompt.section({
    name: 'genui', order: ctx.systemPrompt.getSectionOrder('STRUCTURED_OUTPUT'),
    interpolate: false, text: () => guidance.replace(/^---[\s\S]*?\n---\n/, '').trim()
  })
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
