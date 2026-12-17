// Bound the *whole* message, both to stay within keepalive limits and to
// avoid quietly turning the conversation into an archive of page contents.
export const limit = 8192
export const endpoint = 'api/genui/snapshot'
export const size = text => new TextEncoder().encode(text).length
export const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const key = id => typeof id === 'string' && id.trim().length > 0 && id.length <= 512

export function valid(packet) {
  if (!object(packet) || !key(packet.sessionId)) return false
  if (packet.watch === true) return Object.keys(packet).length === 2
  return key(packet.id) && Array.isArray(packet.views) && packet.views.every(view =>
    object(view) && key(view.view) && object(view.state) && Object.keys(view.state).length > 0)
}
