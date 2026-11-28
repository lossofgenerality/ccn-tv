// CCN TV Authoring Desk · stage 1: the library, the particulars, chapters and the thumbnail.
// Nothing irreversible: every change is reviewed, then saved through PeerTube's API.
// © Computational Classnotes · CC BY-NC-SA 4.0

import Hls from './vendor/hls.min.mjs'
import WaveSurfer from './vendor/wavesurfer.esm.js'
import RegionsPlugin from './vendor/regions.esm.js'
import TimelinePlugin from './vendor/timeline.esm.js'
import { ApiError, isSignedIn, peertube, signIn, signOut } from './api.js'
import { APP_BUILD, CCN_DEFAULTS, LIMITS } from './desk-config.js'

const $ = sel => document.querySelector(sel)
const md = window.markdownit({ html: false, linkify: true, breaks: true })
const LOG_KEY = 'ccn-tv-desk-log'
const FIELDS = [ 'name', 'description', 'tags', 'channelId', 'privacy', 'category', 'language', 'licence' ]
const FIELD_LABELS = {
  name: 'Title', description: 'Description', tags: 'Tags', channelId: 'Channel', privacy: 'Privacy',
  category: 'Category', language: 'Language', licence: 'Licence', chapters: 'Chapters', thumbnail: 'Thumbnail'
}
const PRIVACY_PUBLIC = 1
const PRIVACY_PASSWORD = 5

const state = {
  me: null,
  lookups: null, // { categories, licences, languages, privacies, channels }
  videos: [],
  // The video open in the editor
  video: null,
  original: null,
  edited: null,
  chapters: null,
  editedChapters: null,
  newThumb: null, // Blob
  player: { hls: null, ws: null, regions: null }
}

// ---------------------------------------------------------------------------
// Small helpers

function show (id) {
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== id
  $('#nav').hidden = id === 'view-sign-in'
}

let noticeTimer
function notify (text, isError = false) {
  const n = $('#notice')
  n.textContent = text
  n.classList.toggle('error', isError)
  n.hidden = false
  clearTimeout(noticeTimer)
  if (!isError) noticeTimer = setTimeout(() => { n.hidden = true }, 6000)
}

function errorText (err) {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'Your sign-in has ended. Please sign in again.'
    if (err.status === 403) return `CCN TV refused this: ${err.message}`
    return `CCN TV answered ${err.status}: ${err.message}`
  }
  return String(err && err.message ? err.message : err)
}

function el (tag, props = {}, ...children) {
  const e = document.createElement(tag)
  for (const [ k, v ] of Object.entries(props)) {
    if (k === 'class') e.className = v
    else if (k === 'text') e.textContent = v
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v)
  }
  for (const c of children) if (c !== null && c !== undefined) e.append(c)
  return e
}

export function formatTime (seconds) {
  seconds = Math.max(0, Math.round(seconds || 0))
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const pad = n => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

// "1:02:03", "2:03" or "123" → whole seconds; null if it is not a time.
export function parseTime (text) {
  const t = String(text).trim()
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return null
  return t.split(':').map(Number).reduce((acc, n) => acc * 60 + n, 0)
}

function sameValue (a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

function labelOf (field, value) {
  const L = state.lookups
  if (value === null || value === undefined || value === '') return '(none)'
  switch (field) {
    case 'channelId': return (L.channels.find(c => c.id === value) || {}).displayName || String(value)
    case 'privacy': return L.privacies[value] || String(value)
    case 'category': return L.categories[value] || String(value)
    case 'language': return L.languages[value] || String(value)
    case 'licence': return L.licences[value] || String(value)
    case 'tags': return value.length ? value.join(', ') : '(none)'
    default: return String(value)
  }
}

// ---------------------------------------------------------------------------
// The change log, kept in this browser

function readLog () {
  try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]') } catch { return [] }
}

function appendLog (entry) {
  const log = readLog()
  log.push(entry)
  try { localStorage.setItem(LOG_KEY, JSON.stringify(log)) } catch { /* storage unavailable: shown once, below */ }
}

function renderLog () {
  const list = $('#log-list')
  list.replaceChildren()
  const log = readLog().slice().reverse()
  if (!log.length) list.append(el('li', { class: 'muted', text: 'Nothing has been saved from this browser yet.' }))
  for (const e of log) {
    list.append(el('li', {},
      el('b', { text: `${e.time} · ${e.video}` }), ' ', el('span', { class: 'muted', text: `(${e.uuid}) by ${e.user}` }),
      el('ul', {}, ...e.changes.map(c => el('li', { text: `${c.field}: ${c.before} → ${c.after}` })))
    ))
  }
}

function logAsMarkdown () {
  const lines = [ '# CCN TV Authoring Desk · change log', '', `*Downloaded ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC.*`, '' ]
  readLog().forEach((e, i) => {
    lines.push(`${i + 1}. **${e.time}**, ${e.video} (\`${e.uuid}\`), by ${e.user}:`)
    e.changes.forEach((c, j) => lines.push(`   ${i + 1}.${j + 1}. ${c.field}: ${c.before.replace(/\n/g, ' ')} → ${c.after.replace(/\n/g, ' ')}`))
  })
  lines.push('', '---', CCN_DEFAULTS.copyrightLine, '')
  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// Signing in

async function onSignIn (ev) {
  ev.preventDefault()
  const f = ev.target
  const button = f.querySelector('button')
  button.disabled = true
  try {
    await signIn(f.elements.username.value.trim(), f.elements.password.value, f.elements.otp.value.trim() || undefined)
    f.elements.password.value = ''
    f.elements.otp.value = ''
    $('#otp-row').hidden = true
    await start()
  } catch (err) {
    if (err instanceof ApiError && err.code === 'missing_two_factor') {
      $('#otp-row').hidden = false
      notify('CCN TV asks for your two-factor code as well.')
    } else {
      notify(err instanceof ApiError && err.status === 400 ? 'The username or password was not accepted.' : errorText(err), true)
    }
  } finally {
    button.disabled = false
  }
}

async function loadLookups () {
  const [ categories, licences, languages, privacies ] = await Promise.all([
    peertube.categories(), peertube.licences(), peertube.languages(), peertube.privacies()
  ])
  state.lookups = { categories, licences, languages, privacies, channels: state.me.videoChannels || [] }
}

async function start () {
  state.me = await peertube.me()
  await loadLookups()
  $('#who').textContent = state.me.account ? state.me.account.displayName || state.me.username : state.me.username
  const filter = $('#filter-channel')
  filter.replaceChildren(el('option', { value: '', text: 'All' }),
    ...state.lookups.channels.map(c => el('option', { value: c.id, text: c.displayName })))
  window.addEventListener('hashchange', route)
  await route()
}

// ---------------------------------------------------------------------------
// The library

async function showLibrary () {
  show('view-library')
  teardownPlayer()
  const rows = $('#library-rows')
  rows.replaceChildren(el('tr', {}, el('td', { colspan: 7, class: 'muted', text: 'Reading your videos…' })))
  state.videos = []
  for (let start = 0; ; start += 100) {
    const page = await peertube.myVideos(start, 100)
    state.videos.push(...page.data)
    if (state.videos.length >= page.total || !page.data.length) break
  }
  renderLibrary()
  markLibrary()
}

function renderLibrary () {
  const rows = $('#library-rows')
  const channel = Number($('#filter-channel').value) || null
  const videos = state.videos.filter(v => !channel || (v.channel && v.channel.id === channel))
  $('#library-empty').hidden = videos.length > 0
  rows.replaceChildren(...videos.map(v => el('tr', { 'data-uuid': v.uuid },
    el('td', {}, v.thumbnailPath ? el('img', { src: v.thumbnailPath, alt: '', loading: 'lazy' }) : null),
    el('td', {}, el('a', { href: `#/video/${v.uuid}`, class: 'link', text: v.name })),
    el('td', { text: v.channel ? v.channel.displayName : '' }),
    el('td', { text: v.privacy ? v.privacy.label : '' }),
    el('td', { class: 'mono', text: v.isLive ? 'live' : formatTime(v.duration) }),
    el('td', { class: 'marks' }, el('span', { class: 'muted small', text: '…' })),
    el('td', {}, el('a', { href: `#/video/${v.uuid}`, text: 'Open' }))
  )))
}

// What is still missing on each video: CCN's licence, chapters, captions. Read a few at a time.
async function markLibrary () {
  const queue = state.videos.slice()
  const worker = async () => {
    while (queue.length) {
      const v = queue.shift()
      const todo = []
      if (!v.licence || v.licence.id !== CCN_DEFAULTS.licenceId) todo.push('licence')
      try {
        const [ ch, cap ] = await Promise.all([ peertube.chapters(v.uuid), peertube.captions(v.uuid) ])
        if (!v.isLive && !(ch.chapters || []).length) todo.push('chapters')
        if (!(cap.total || (cap.data || []).length)) todo.push('captions')
      } catch { todo.push('?') }
      const cell = document.querySelector(`tr[data-uuid="${v.uuid}"] .marks`)
      if (cell) {
        cell.replaceChildren(...(todo.length
          ? todo.map(t => el('span', { class: 'todo', text: t }))
          : [ el('span', { class: 'done', text: '✓ complete' }) ]))
      }
    }
  }
  await Promise.all([ worker(), worker(), worker(), worker() ])
}

// ---------------------------------------------------------------------------
// The editor

function fieldsOf (v) {
  return {
    name: v.name || '',
    description: v.description || '',
    tags: v.tags || [],
    channelId: v.channel ? v.channel.id : null,
    privacy: v.privacy ? v.privacy.id : null,
    category: v.category && v.category.id !== null ? v.category.id : null,
    language: v.language && v.language.id !== null ? v.language.id : null,
    licence: v.licence && v.licence.id !== null ? v.licence.id : null
  }
}

function fillSelect (select, entries, current, withNone) {
  const opts = withNone ? [ el('option', { value: '', text: '(none)' }) ] : []
  for (const [ value, text ] of entries) opts.push(el('option', { value, text }))
  select.replaceChildren(...opts)
  select.value = current === null || current === undefined ? '' : String(current)
}

async function showEditor (uuid) {
  show('view-editor')
  teardownPlayer()
  const [ video, chapters, captions ] = await Promise.all([ peertube.video(uuid), peertube.chapters(uuid), peertube.captions(uuid) ])
  state.video = video
  state.original = fieldsOf(video)
  state.edited = structuredClone(state.original)
  state.chapters = (chapters.chapters || []).map(c => ({ timecode: c.timecode, title: c.title }))
  state.editedChapters = structuredClone(state.chapters)
  state.newThumb = null

  $('#editor-title').textContent = video.name
  $('#editor-watch').href = `/w/${video.shortUUID || video.uuid}`

  const f = $('#particulars')
  f.elements.name.value = state.edited.name
  f.elements.description.value = state.edited.description
  f.elements.tags.value = state.edited.tags.join(', ')
  const L = state.lookups
  fillSelect(f.elements.channelId, L.channels.map(c => [ c.id, c.displayName ]), state.edited.channelId, false)
  // Password protection needs passwords, which the Desk does not handle: offered only if already set.
  const privacies = Object.entries(L.privacies).filter(([ id ]) => Number(id) !== PRIVACY_PASSWORD || state.edited.privacy === PRIVACY_PASSWORD)
  fillSelect(f.elements.privacy, privacies, state.edited.privacy, false)
  fillSelect(f.elements.category, Object.entries(L.categories), state.edited.category, true)
  fillSelect(f.elements.language, Object.entries(L.languages).sort((a, b) => a[1].localeCompare(b[1])), state.edited.language, true)
  fillSelect(f.elements.licence, Object.entries(L.licences), state.edited.licence, true)
  renderPreview()

  $('#thumb-current').src = video.thumbnailPath || ''
  $('#thumb-new-fig').hidden = true

  const capList = $('#caption-list')
  capList.replaceChildren(...((captions.data || []).length
    ? captions.data.map(c => el('li', { text: `${c.language.label}${c.automaticallyGenerated ? ' (generated automatically)' : ''}` }))
    : [ el('li', { class: 'muted', text: 'No captions yet.' }) ]))

  $('#add-chapter').disabled = !!video.isLive
  $('#take-frame').disabled = false
  renderChapters()
  refreshChangeCount()
  await setupPlayer(video)
}

function readForm () {
  const f = $('#particulars')
  const num = v => (v === '' ? null : Number(v))
  state.edited = {
    name: f.elements.name.value.trim(),
    description: f.elements.description.value,
    tags: f.elements.tags.value.split(',').map(t => t.trim()).filter(Boolean),
    channelId: num(f.elements.channelId.value),
    privacy: num(f.elements.privacy.value),
    category: num(f.elements.category.value),
    language: f.elements.language.value === '' ? null : f.elements.language.value,
    licence: num(f.elements.licence.value)
  }
  renderPreview()
  refreshChangeCount()
}

function renderPreview () {
  $('#description-preview').innerHTML = md.render(state.edited.description || '')
}

function applyDefaults () {
  const f = $('#particulars')
  f.elements.licence.value = String(CCN_DEFAULTS.licenceId)
  if (!f.elements.description.value.includes(CCN_DEFAULTS.copyrightLine)) {
    const d = f.elements.description.value.replace(/\s+$/, '')
    f.elements.description.value = (d ? d + '\n\n' : '') + CCN_DEFAULTS.creditsBlock
  }
  readForm()
  notify('CCN\'s licence and credits are applied; nothing is saved until you review and save.')
}

// The changes, as [{ field, before, after }] for review, and the payloads to send.
function collectChanges () {
  const changes = []
  const payload = {}
  for (const k of FIELDS) {
    if (!sameValue(state.original[k], state.edited[k])) {
      changes.push({ field: k, before: labelOf(k, state.original[k]), after: labelOf(k, state.edited[k]) })
      payload[k] = state.edited[k]
    }
  }
  const sortChapters = list => list.slice().sort((a, b) => a.timecode - b.timecode)
  const chaptersChanged = !sameValue(sortChapters(state.chapters), sortChapters(state.editedChapters))
  if (chaptersChanged) {
    const show = list => sortChapters(list).map(c => `${formatTime(c.timecode)} ${c.title}`).join('\n') || '(none)'
    changes.push({ field: 'chapters', before: show(state.chapters), after: show(state.editedChapters) })
  }
  if (state.newThumb) changes.push({ field: 'thumbnail', before: 'the current image', after: 'the frame chosen' })
  return { changes, payload, chaptersChanged }
}

function problems () {
  const e = state.edited
  const out = []
  if (e.name.length < LIMITS.name[0] || e.name.length > LIMITS.name[1]) out.push(`The title must be ${LIMITS.name[0]} to ${LIMITS.name[1]} characters.`)
  if (e.description && (e.description.length < LIMITS.description[0] || e.description.length > LIMITS.description[1])) {
    out.push(`The description must be ${LIMITS.description[0]} to ${LIMITS.description[1]} characters, or empty.`)
  }
  if (e.tags.length > LIMITS.tags) out.push(`At most ${LIMITS.tags} tags.`)
  for (const t of e.tags) if (t.length < LIMITS.tag[0] || t.length > LIMITS.tag[1]) out.push(`The tag "${t}" must be ${LIMITS.tag[0]} to ${LIMITS.tag[1]} characters.`)
  const seen = new Set()
  for (const c of state.editedChapters) {
    if (c.title.trim().length < LIMITS.chapterTitle[0] || c.title.length > LIMITS.chapterTitle[1]) {
      out.push(`Chapter at ${formatTime(c.timecode)}: its title must be ${LIMITS.chapterTitle[0]} to ${LIMITS.chapterTitle[1]} characters.`)
    }
    if (seen.has(c.timecode)) out.push(`Two chapters start at ${formatTime(c.timecode)}; each must start at its own second.`)
    seen.add(c.timecode)
    if (state.video && c.timecode > state.video.duration) out.push(`The chapter at ${formatTime(c.timecode)} starts after the video ends.`)
  }
  return out
}

function refreshChangeCount () {
  if (!state.original) return
  const { changes } = collectChanges()
  $('#change-count').textContent = changes.length ? `${changes.length} change${changes.length > 1 ? 's' : ''} not yet saved.` : 'No changes.'
  $('#review').disabled = changes.length === 0
  $('#particulars').elements.name.classList.toggle('invalid', state.edited.name.length < LIMITS.name[0])
}

function openReview () {
  const issues = problems()
  if (issues.length) { notify(issues.join(' '), true); return }
  const { changes } = collectChanges()
  $('#review-rows').replaceChildren(...changes.map(c => el('tr', {},
    el('th', { text: FIELD_LABELS[c.field] }), el('td', { class: 'old', text: c.before }), el('td', { text: c.after }))))
  $('#review-public').hidden = !(state.edited.privacy === PRIVACY_PUBLIC && state.original.privacy !== PRIVACY_PUBLIC)
  $('#review-dialog').showModal()
}

async function save () {
  const { changes, payload, chaptersChanged } = collectChanges()
  const uuid = state.video.uuid
  const done = []
  try {
    if (Object.keys(payload).length) { await peertube.updateVideo(uuid, payload); done.push('particulars') }
    if (chaptersChanged) {
      const chapters = state.editedChapters.slice().sort((a, b) => a.timecode - b.timecode).map(c => ({ timecode: c.timecode, title: c.title.trim() }))
      await peertube.updateChapters(uuid, chapters)
      done.push('chapters')
    }
    if (state.newThumb) { await peertube.updateThumbnail(uuid, state.newThumb); done.push('thumbnail') }
  } catch (err) {
    notify(`Saved: ${done.join(', ') || 'nothing'}. Then ${errorText(err)}`, true)
    if (done.length) logChanges(changes.filter(c => done.includes(c.field === 'chapters' || c.field === 'thumbnail' ? c.field : 'particulars')))
    return
  }
  logChanges(changes)
  notify(`Saved to CCN TV: ${done.join(', ')}.`)
  await showEditor(uuid)
}

function logChanges (changes) {
  if (!changes.length) return
  appendLog({
    time: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
    uuid: state.video.uuid,
    video: state.edited.name || state.video.name,
    user: state.me.username,
    changes
  })
}

// ---------------------------------------------------------------------------
// Chapters

function renderChapters () {
  const list = $('#chapter-list')
  const sorted = state.editedChapters.slice().sort((a, b) => a.timecode - b.timecode)
  state.editedChapters = sorted
  $('#chapters-empty').hidden = sorted.length > 0
  list.replaceChildren(...sorted.map((c, i) => el('li', {},
    el('div', { class: 'chapter' },
      el('input', {
        value: formatTime(c.timecode), class: 'mono', 'aria-label': 'Start',
        onchange: e => {
          const t = parseTime(e.target.value)
          if (t === null) { e.target.classList.add('invalid'); return }
          c.timecode = t
          chaptersChanged()
        }
      }),
      el('input', {
        value: c.title, maxlength: LIMITS.chapterTitle[1], 'aria-label': 'Chapter title', placeholder: 'Chapter title',
        oninput: e => { c.title = e.target.value; refreshChangeCount(); drawMarkers() }
      }),
      el('button', { type: 'button', title: 'Go to this chapter', text: '▶', onclick: () => { $('#player').currentTime = c.timecode } }),
      el('button', {
        type: 'button', title: 'Take this chapter out of the list', text: '✕',
        onclick: () => { state.editedChapters.splice(i, 1); chaptersChanged() }
      })
    )
  )))
}

function chaptersChanged () {
  renderChapters()
  drawMarkers()
  refreshChangeCount()
}

function addChapter () {
  const t = Math.floor($('#player').currentTime || 0)
  if (state.editedChapters.some(c => c.timecode === t)) { notify(`A chapter already starts at ${formatTime(t)}.`, true); return }
  state.editedChapters.push({ timecode: t, title: '' })
  chaptersChanged()
  const idx = state.editedChapters.findIndex(c => c.timecode === t)
  const input = document.querySelectorAll('#chapter-list .chapter')[idx]
  if (input) input.children[1].focus()
}

function drawMarkers () {
  const r = state.player.regions
  if (!r) return
  r.clearRegions()
  state.editedChapters.forEach((c, i) => {
    r.addRegion({ id: `chapter-${i}`, start: c.timecode, content: c.title || '…', color: 'rgba(255, 140, 26, 0.95)', drag: true, resize: false })
  })
}

// ---------------------------------------------------------------------------
// The player, the sound wave and the thumbnail

function teardownPlayer () {
  const p = state.player
  if (p.ws) { try { p.ws.destroy() } catch { /* already gone */ } }
  if (p.hls) { try { p.hls.destroy() } catch { /* already gone */ } }
  state.player = { hls: null, ws: null, regions: null }
  const v = $('#player')
  v.pause()
  v.removeAttribute('src')
  v.load()
  $('#waveform').replaceChildren()
}

function withToken (url, token, reinject) {
  if (!token) return url
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}videoFileToken=${encodeURIComponent(token)}${reinject ? '&reinjectVideoFileToken=true' : ''}`
}

async function setupPlayer (video) {
  const v = $('#player')
  // Private and internal videos need a file key, which PeerTube gives to the signed-in author.
  let token = null
  if (video.privacy && video.privacy.id !== PRIVACY_PUBLIC && video.privacy.id !== 2) {
    try { token = (await peertube.fileToken(video.uuid)).files.token } catch { token = null }
  }

  const hlsPlaylist = (video.streamingPlaylists || [])[0]
  const webFiles = (video.files || []).slice().sort((a, b) => b.resolution.id - a.resolution.id)
  if (hlsPlaylist && Hls.isSupported()) {
    const hls = new Hls({ enableWorker: false })
    hls.loadSource(withToken(hlsPlaylist.playlistUrl, token, true))
    hls.attachMedia(v)
    state.player.hls = hls
  } else if (hlsPlaylist && v.canPlayType('application/vnd.apple.mpegurl')) {
    v.src = withToken(hlsPlaylist.playlistUrl, token, true)
  } else if (webFiles.length) {
    v.src = withToken(webFiles[0].fileUrl, token, false)
  } else {
    $('#wave-note').textContent = 'This video has no playable file yet (it may still be processing).'
    return
  }
  v.addEventListener('timeupdate', () => { $('#playhead').textContent = formatTime(v.currentTime) })

  const duration = video.duration || 1
  const flat = new Float32Array(800)
  const regions = RegionsPlugin.create()
  const ws = WaveSurfer.create({
    container: '#waveform',
    media: v,
    peaks: [ flat ],
    duration,
    height: 80,
    waveColor: '#7a4a1a',
    progressColor: '#ff8c1a',
    cursorColor: '#ffffff',
    normalize: true,
    plugins: [ regions, TimelinePlugin.create({ height: 16, style: { color: '#a3a3ab', fontSize: '11px' } }) ]
  })
  state.player.ws = ws
  state.player.regions = regions
  ws.on('ready', drawMarkers)
  regions.on('region-updated', region => {
    const i = Number(region.id.split('-')[1])
    const c = state.editedChapters[i]
    if (!c) return
    let t = Math.max(0, Math.round(region.start))
    while (state.editedChapters.some((o, j) => j !== i && o.timecode === t)) t += 1
    c.timecode = t
    renderChapters()
    drawMarkers()
    refreshChangeCount()
  })
  regions.on('region-clicked', (region, e) => { e.stopPropagation(); v.currentTime = region.start })

  $('#wave-note').textContent = 'Drawing the sound wave…'
  const peaks = await computePeaks(video, token)
  if (state.player.ws !== ws) return // another video was opened meanwhile
  if (peaks) {
    // The same source is passed back, so that wavesurfer leaves the player's stream untouched.
    await ws.load(v.currentSrc || v.src || '', [ peaks ], duration).catch(() => {})
    $('#wave-note').textContent = ''
  } else {
    $('#wave-note').textContent = 'The sound wave could not be drawn for this video; the timeline and markers work without it.'
  }
  drawMarkers()
}

// The sound wave, from the smallest file of the video (its audio-only file where there is one).
async function computePeaks (video, token) {
  const hlsFiles = ((video.streamingPlaylists || [])[0] || {}).files || []
  const all = [ ...hlsFiles, ...(video.files || []) ].filter(f => f.fileUrl)
  if (!all.length) return null
  const audioOnly = all.find(f => f.resolution && f.resolution.id === 0)
  const file = audioOnly || all.slice().sort((a, b) => (a.size || 0) - (b.size || 0))[0]
  if ((file.size || 0) > 150 * 1024 * 1024) return null
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 60000)
    const buf = await fetch(withToken(file.fileUrl, token, false), { signal: ctrl.signal }).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.arrayBuffer()
    })
    clearTimeout(timer)
    const ac = new (window.AudioContext || window.webkitAudioContext)()
    const audio = await ac.decodeAudioData(buf)
    ac.close()
    const data = audio.getChannelData(0)
    const n = 1500
    const step = Math.max(1, Math.floor(data.length / n))
    const peaks = new Float32Array(Math.ceil(data.length / step))
    for (let i = 0, k = 0; i < data.length; i += step, k++) {
      let max = 0
      for (let j = i; j < Math.min(i + step, data.length); j++) { const a = Math.abs(data[j]); if (a > max) max = a }
      peaks[k] = max
    }
    return peaks
  } catch {
    return null
  }
}

function takeFrame () {
  const v = $('#player')
  if (!v.videoWidth) { notify('Play the video to the frame you want first.', true); return }
  const canvas = document.createElement('canvas')
  canvas.width = v.videoWidth
  canvas.height = v.videoHeight
  canvas.getContext('2d').drawImage(v, 0, 0)
  canvas.toBlob(blob => {
    if (!blob) { notify('This frame could not be taken.', true); return }
    state.newThumb = blob
    const img = $('#thumb-new')
    if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src)
    img.src = URL.createObjectURL(blob)
    $('#thumb-new-fig').hidden = false
    refreshChangeCount()
  }, 'image/jpeg', 0.9)
}

// ---------------------------------------------------------------------------
// Routing: #/ the library, #/video/<uuid> the editor, #/log the change log

let currentHash = location.hash || '#/'
async function route () {
  if (!isSignedIn()) { show('view-sign-in'); return }
  if (hasUnsaved() && (location.hash || '#/') !== currentHash &&
      !window.confirm('This video has changes that are not saved. Leave them?')) {
    history.replaceState(null, '', currentHash)
    return
  }
  currentHash = location.hash || '#/'
  const hash = location.hash || '#/'
  try {
    const m = hash.match(/^#\/video\/([\w-]+)$/)
    if (m) await showEditor(m[1])
    else if (hash === '#/log') { teardownPlayer(); show('view-log'); renderLog() } else await showLibrary()
  } catch (err) {
    notify(errorText(err), true)
    if (!isSignedIn()) show('view-sign-in')
  }
}

function hasUnsaved () {
  return state.original && !$('#view-editor').hidden && collectChanges().changes.length > 0
}

// ---------------------------------------------------------------------------

$('#build').textContent = APP_BUILD
$('#sign-in-form').addEventListener('submit', onSignIn)
$('#sign-out').addEventListener('click', async () => { await signOut(); location.hash = '#/'; show('view-sign-in') })
$('#nav-library').addEventListener('click', () => { location.hash = '#/' })
$('#nav-log').addEventListener('click', () => { location.hash = '#/log' })
$('#filter-channel').addEventListener('change', () => { renderLibrary(); markLibrary() })
$('#particulars').addEventListener('input', readForm)
$('#particulars').addEventListener('change', readForm)
$('#ccn-defaults').addEventListener('click', applyDefaults)
$('#add-chapter').addEventListener('click', addChapter)
$('#take-frame').addEventListener('click', takeFrame)
$('#thumb-undo').addEventListener('click', () => { state.newThumb = null; $('#thumb-new-fig').hidden = true; refreshChangeCount() })
$('#discard').addEventListener('click', () => { if (state.video) showEditor(state.video.uuid) })
$('#review').addEventListener('click', openReview)
$('#review-dialog').addEventListener('close', () => { if ($('#review-dialog').returnValue === 'save') save() })
$('#log-download').addEventListener('click', () => {
  const a = el('a', { href: URL.createObjectURL(new Blob([ logAsMarkdown() ], { type: 'text/markdown' })), download: 'ccn-tv-desk-log.md' })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
})
window.addEventListener('beforeunload', e => { if (hasUnsaved()) { e.preventDefault(); e.returnValue = '' } })

if (isSignedIn()) start().catch(err => { notify(errorText(err), true); show('view-sign-in') })
else show('view-sign-in')
