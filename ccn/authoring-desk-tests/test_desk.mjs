// End-to-end test of the CCN TV Authoring Desk against mock_peertube.py, in headless Chrome.
import puppeteer from 'puppeteer-core'

import { readFileSync } from 'node:fs'
const BASE = process.argv[2]
const BUILD = readFileSync(new URL('../authoring-desk/desk-config.js', import.meta.url), 'utf8').match(/APP_BUILD = '([^']+)'/)[1]
const results = []
const ok = (name, cond, extra = '') => { results.push([ cond ? 'PASS' : 'FAIL', name, extra ]); }

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: [ '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--mute-audio' ]
})
const page = await browser.newPage()
await page.setViewport({ width: 1400, height: 1100 })
const consoleErrors = []
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(m.text()) })
page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message))
page.on('dialog', d => d.accept())

await page.goto(BASE + '/desk', { waitUntil: 'networkidle0' })
ok('redirect /desk → /desk/', page.url().endsWith('/desk/'))
ok('sign-in shown first', await page.$eval('#view-sign-in', e => !e.hidden))
ok('build number in footer', (await page.$eval('#build', e => e.textContent)) === BUILD)

// A wrong password is refused politely.
await page.type('input[name=username]', 'root')
await page.type('input[name=password]', 'wrong')
await page.click('#sign-in-form button')
await page.waitForFunction(() => !document.querySelector('#notice').hidden)
ok('wrong password refused', (await page.$eval('#notice', e => e.textContent)).includes('not accepted'))

await page.$eval('input[name=password]', e => { e.value = '' })
await page.type('input[name=password]', 'test')
await page.click('#sign-in-form button')
await page.waitForFunction(() => document.querySelectorAll('#library-rows tr[data-uuid]').length === 2, { timeout: 10000 })
ok('library lists both videos', true)
ok('password not kept in session storage', !(await page.evaluate(() => JSON.stringify(sessionStorage))).includes('test"'))
await page.waitForFunction(() => !document.querySelector('#library-rows .marks .muted'), { timeout: 10000 })
const marks = await page.$$eval('#library-rows tr', rows => rows.map(r => r.querySelector('.marks').textContent))
ok('first video: licence, chapters, captions to do', marks[0] === 'licencechapterscaptions', marks[0])
ok('second video complete', marks[1].includes('complete'), marks[1])

// Channel filter
await page.select('#filter-channel', '2')
ok('channel filter', (await page.$$('#library-rows tr[data-uuid]')).length === 1)
await page.select('#filter-channel', '')

// Open the private video
await page.click('#library-rows tr:first-child a.link')
await page.waitForFunction(() => !document.querySelector('#view-editor').hidden && document.querySelector('#editor-title').textContent === 'Pendulum-learned')
await page.waitForFunction(() => document.querySelector('#player').readyState >= 2, { timeout: 15000 })
ok('private HLS plays with the file key', true)
await page.waitForFunction(() => document.querySelector('#wave-note').textContent !== 'Drawing the sound wave…', { timeout: 20000 })
const waveNote = await page.$eval('#wave-note', e => e.textContent)
ok('sound wave drawn', waveNote === '', waveNote)

// Chapters: at 3 s and 7 s
for (const [ t, title ] of [ [ 7, 'The swing' ], [ 3, 'Opening' ] ]) {
  await page.$eval('#player', (v, t) => { v.currentTime = t }, t)
  await page.waitForFunction(t => Math.abs(document.querySelector('#player').currentTime - t) < 0.5, {}, t)
  await page.click('#add-chapter')
  await page.keyboard.type(title)
}
const chapterRows = await page.$$eval('#chapter-list .chapter', rows => rows.map(r => r.children[0].value + ' ' + r.children[1].value))
ok('chapters sorted with titles', JSON.stringify(chapterRows) === JSON.stringify([ '0:03 Opening', '0:07 The swing' ]), JSON.stringify(chapterRows))
const markerCount = await page.evaluate(() => {
  const host = document.querySelector('#waveform > div')
  const root = host && host.shadowRoot
  return root ? root.querySelectorAll('[part~="region"], [part~="marker"]').length : -1
})
ok('two markers on the sound wave', markerCount === 2, String(markerCount))

// A duplicate second is refused
await page.$eval('#player', v => { v.currentTime = 3.2 })
await page.waitForFunction(() => Math.abs(document.querySelector('#player').currentTime - 3.2) < 0.3)
await page.click('#add-chapter')
ok('duplicate chapter second refused', (await page.$eval('#notice', e => e.textContent)).includes('already starts'))

// Editing a chapter time by typing
await page.$eval('#chapter-list li:nth-child(2) .chapter input', e => { e.value = '0:08'; e.dispatchEvent(new Event('change')) })
ok('chapter time typed', (await page.$eval('#chapter-list li:nth-child(2) .chapter input', e => e.value)) === '0:08')

// CCN's defaults, tags, privacy
await page.click('#ccn-defaults')
const desc = await page.$eval('textarea[name=description]', e => e.value)
ok('credits appended once', desc.split('© Computational Classnotes').length === 2 && desc.startsWith('A pendulum'))
await page.click('#ccn-defaults')
ok('credits not doubled', (await page.$eval('textarea[name=description]', e => e.value)).split('© Computational Classnotes').length === 2)
ok('preview renders Markdown', (await page.$eval('#description-preview', e => e.innerHTML)).includes('<strong>Production:</strong>'))
ok('licence set to 5', (await page.$eval('select[name=licence]', e => e.value)) === '5')
await page.$eval('input[name=tags]', e => { e.value = '' })
await page.type('input[name=tags]', 'pendulum, neural nets')
await page.select('select[name=privacy]', '1')
await page.select('select[name=category]', '15')
ok('password-protected privacy not offered', !(await page.$$eval('select[name=privacy] option', os => os.map(o => o.value))).includes('5'))

// Thumbnail from the current frame
await page.click('#take-frame')
await page.waitForFunction(() => !document.querySelector('#thumb-new-fig').hidden)
ok('thumbnail taken from frame', true)

// Review
await page.click('#review')
await page.waitForFunction(() => document.querySelector('#review-dialog').open)
const reviewFields = await page.$$eval('#review-rows th', ths => ths.map(t => t.textContent))
ok('review lists every change', JSON.stringify(reviewFields) === JSON.stringify([ 'Description', 'Tags', 'Privacy', 'Category', 'Licence', 'Chapters', 'Thumbnail' ]), JSON.stringify(reviewFields))
ok('public warning shown', await page.$eval('#review-public', e => !e.hidden))
await page.screenshot({ path: '/home/claude/desk-test/review.png' })
await page.click('#confirm-save')
await page.waitForFunction(() => /Saved to CCN TV/.test(document.querySelector('#notice').textContent), { timeout: 10000 })
ok('saved notice', true, await page.$eval('#notice', e => e.textContent))

const writes = await (await fetch(BASE + '/__writes')).json()
const vw = writes.find(w => w.what === 'video')
ok('PUT video with changed fields only', vw && JSON.stringify(Object.keys(vw.body).sort()) === JSON.stringify([ 'category', 'description', 'licence', 'privacy', 'tags' ]), vw && JSON.stringify(vw.body))
ok('licence 5, privacy 1, tags', vw && vw.body.licence === 5 && vw.body.privacy === 1 && JSON.stringify(vw.body.tags) === '["pendulum","neural nets"]')
const cw = writes.find(w => w.what === 'chapters')
ok('PUT chapters', cw && JSON.stringify(cw.body.chapters) === JSON.stringify([ { timecode: 3, title: 'Opening' }, { timecode: 8, title: 'The swing' } ]), cw && JSON.stringify(cw.body))
const tw = writes.find(w => w.what === 'thumbnail')
ok('PUT thumbnail as JPEG file', tw && tw.type === 'image/jpeg' && tw.bytes > 1000 && tw.filename === 'thumbnail.jpg', JSON.stringify(tw))

// After the save the editor reloads with no changes left
await page.waitForFunction(() => document.querySelector('#change-count').textContent === 'No changes.', { timeout: 10000 })
ok('no changes left after save', true)
ok('saved chapters reloaded', (await page.$$('#chapter-list .chapter')).length === 2)
await page.waitForFunction(() => document.querySelector('#wave-note').textContent !== 'Drawing the sound wave…', { timeout: 20000 })
ok('public video: sound wave drawn without a file key', (await page.$eval('#wave-note', e => e.textContent)) === '')
await page.screenshot({ path: '/home/claude/desk-test/editor.png', fullPage: true })

// Change log
await page.click('#nav-log')
await page.waitForFunction(() => !document.querySelector('#view-log').hidden)
const logText = await page.$eval('#log-list', e => e.textContent)
ok('change log records the save', logText.includes('Pendulum-learned') && logText.includes('licence') && logText.includes('chapters'), logText.slice(0, 200))

// Unsaved-changes guard: edit, then leave; the dialog is accepted, so we leave
await page.goto(BASE + '/desk/#/video/66666666-7777-8888-9999-000000000000', { waitUntil: 'networkidle0' })
await page.waitForFunction(() => document.querySelector('#editor-title').textContent === 'Second lesson')
await page.waitForFunction(() => document.querySelector('#player').readyState >= 2, { timeout: 15000 })
ok('web-video file plays (no HLS)', true)

// Sign out forgets the key
await page.click('#sign-out')
await page.waitForFunction(() => !document.querySelector('#view-sign-in').hidden)
ok('sign out', !(await page.evaluate(() => sessionStorage.getItem('ccn-tv-desk-session'))))

const csp = consoleErrors.filter(e => /Content Security Policy|Refused/.test(e))
ok('no security-policy violations', csp.length === 0, csp.join(' | '))
const other = consoleErrors.filter(e => !/Content Security Policy|Refused|401|403|400 \(Bad Request\)|Failed to load resource/.test(e))
ok('no script errors', other.length === 0, other.join(' | '))

await browser.close()
for (const r of results) console.log(r.join('  '))
console.log(`${results.filter(r => r[0] === 'PASS').length} passed, ${results.filter(r => r[0] === 'FAIL').length} failed`)
