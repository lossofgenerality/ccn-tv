// CCN TV Authoring Desk · the PeerTube client
// Every call goes to PeerTube's own REST API at the same address as this page
// (PeerTube issues sign-in keys only to pages opened at its configured address).
// The sign-in key is kept in this tab's session storage only, never in a file.
// Calls checked against PeerTube v8.3.2 (server/core/controllers/api/).
// © Computational Classnotes · CC BY-NC-SA 4.0

const API = '/api/v1'
const SESSION_KEY = 'ccn-tv-desk-session'

export class ApiError extends Error {
  constructor (status, body) {
    super((body && (body.detail || body.error || body.message)) || `PeerTube answered ${status}`)
    this.status = status
    this.body = body
    this.code = body && body.code
  }
}

function readSession () {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null') } catch { return null }
}

function writeSession (s) {
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else sessionStorage.removeItem(SESSION_KEY)
  } catch { /* storage unavailable: the session lasts until the page is reloaded */ }
  memorySession = s
}

let memorySession = readSession()

export function isSignedIn () {
  return !!(memorySession && memorySession.access_token)
}

async function parse (res) {
  if (res.status === 204) return null
  const text = await res.text()
  if (!text) return null
  try { return JSON.parse(text) } catch { return text }
}

async function tokenRequest (params) {
  const client = await fetch(`${API}/oauth-clients/local`).then(parse)
  const body = new URLSearchParams({ client_id: client.client_id, client_secret: client.client_secret, ...params })
  return body
}

// Signs in with the author's own PeerTube account. otp: the two-factor code, when PeerTube asks for one.
export async function signIn (username, password, otp) {
  const body = await tokenRequest({ grant_type: 'password', response_type: 'code', username, password })
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' }
  if (otp) headers['x-peertube-otp'] = otp
  const res = await fetch(`${API}/users/token`, { method: 'POST', headers, body })
  const data = await parse(res)
  if (!res.ok) throw new ApiError(res.status, data)
  writeSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in || 0) * 1000
  })
}

async function refresh () {
  if (!memorySession || !memorySession.refresh_token) return false
  const body = await tokenRequest({ grant_type: 'refresh_token', refresh_token: memorySession.refresh_token })
  const res = await fetch(`${API}/users/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body
  })
  if (!res.ok) { writeSession(null); return false }
  const data = await parse(res)
  writeSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in || 0) * 1000
  })
  return true
}

export async function signOut () {
  if (isSignedIn()) {
    try { await call('POST', '/users/revoke-token') } catch { /* the key is forgotten here regardless */ }
  }
  writeSession(null)
}

// One call to PeerTube. body: an object (sent as JSON), a FormData, or nothing.
export async function call (method, path, body, retried = false) {
  const headers = {}
  if (memorySession && memorySession.access_token) headers.Authorization = `Bearer ${memorySession.access_token}`
  let payload
  if (body instanceof FormData) payload = body
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }

  const res = await fetch(API + path, { method, headers, body: payload })
  if (res.status === 401 && !retried && await refresh()) return call(method, path, body, true)
  const data = await parse(res)
  if (res.status === 401) writeSession(null)
  if (!res.ok) throw new ApiError(res.status, data)
  return data
}

export const peertube = {
  me: () => call('GET', '/users/me'),
  myVideos: (start = 0, count = 100) => call('GET', `/users/me/videos?start=${start}&count=${count}&sort=-publishedAt`),
  video: id => call('GET', `/videos/${encodeURIComponent(id)}`),
  chapters: id => call('GET', `/videos/${encodeURIComponent(id)}/chapters`),
  captions: id => call('GET', `/videos/${encodeURIComponent(id)}/captions`),
  fileToken: id => call('POST', `/videos/${encodeURIComponent(id)}/token`),
  categories: () => call('GET', '/videos/categories'),
  licences: () => call('GET', '/videos/licences'),
  languages: () => call('GET', '/videos/languages'),
  privacies: () => call('GET', '/videos/privacies'),
  // PUT /api/v1/videos/:id answers 204 with no body.
  updateVideo: (id, fields) => call('PUT', `/videos/${encodeURIComponent(id)}`, fields),
  updateThumbnail: (id, blob) => {
    const fd = new FormData()
    fd.append('thumbnailfile', blob, 'thumbnail.jpg')
    return call('PUT', `/videos/${encodeURIComponent(id)}`, fd)
  },
  // chapters: [{ timecode: whole seconds, title: 1 to 100 characters }]
  updateChapters: (id, chapters) => call('PUT', `/videos/${encodeURIComponent(id)}/chapters`, { chapters })
}
