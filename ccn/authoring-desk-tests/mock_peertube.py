"""A stand-in for PeerTube v8.3.2 and Caddy, for testing the CCN TV Authoring Desk only.

It answers the calls the Desk makes, in PeerTube's shapes, and serves /desk/ from the
repository with the same security header as ccn-tv-caddy-site.sh. Every write is recorded
at /__writes for the test to check.
"""
import json, re, sys
from email.parser import BytesParser
from email.policy import default as email_default
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse, parse_qs

DESK = Path(sys.argv[1])
STATIC = Path(sys.argv[2])
PORT = int(sys.argv[3])
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
       "media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; "
       "form-action 'self'; frame-ancestors 'none'")
TOKEN = 'test-access-token'
UUID = '11111111-2222-3333-4444-555555555555'
UUID2 = '66666666-7777-8888-9999-000000000000'
WRITES = []

VIDEOS = {
  UUID: dict(uuid=UUID, shortUUID='short1', name='Pendulum-learned', description='A pendulum, learned by a neuronal net.',
             tags=['pendulum'], duration=12, isLive=False, thumbnailPath='/static/thumb.jpg',
             privacy={'id': 3, 'label': 'Private'}, licence={'id': None, 'label': 'Unknown'},
             category={'id': None, 'label': 'Unknown'}, language={'id': None, 'label': 'Unknown'},
             channel={'id': 1, 'displayName': 'Root channel'},
             streamingPlaylists=[{'playlistUrl': '/static/hls/master.m3u8',
                                  'files': [{'resolution': {'id': 0, 'label': 'Audio'}, 'size': 107268, 'fileUrl': '/static/audio.mp4'}]}],
             files=[]),
  UUID2: dict(uuid=UUID2, shortUUID='short2', name='Second lesson', description='', tags=[], duration=12, isLive=False,
              thumbnailPath='/static/thumb.jpg', privacy={'id': 1, 'label': 'Public'}, licence={'id': 5, 'label': 'Attribution - Non Commercial - Share Alike'},
              category={'id': 13, 'label': 'Education'}, language={'id': 'en', 'label': 'English'},
              channel={'id': 2, 'displayName': 'CCN Lessons'}, streamingPlaylists=[],
              files=[{'resolution': {'id': 360, 'label': '360p'}, 'size': 192924, 'fileUrl': '/static/web-360.mp4'}]),
}
CHAPTERS = {UUID: [], UUID2: [{'timecode': 0, 'title': 'Opening'}]}
CAPTIONS = {UUID: [], UUID2: [{'language': {'id': 'en', 'label': 'English'}, 'automaticallyGenerated': True}]}
LOOKUPS = {
  'categories': {'13': 'Education', '15': 'Science & Technology'},
  'licences': {'1': 'Attribution', '5': 'Attribution - Non Commercial - Share Alike', '7': 'Public Domain Dedication'},
  'languages': {'en': 'English', 'ga': 'Irish', 'ja': 'Japanese'},
  'privacies': {'1': 'Public', '2': 'Unlisted', '3': 'Private', '4': 'Internal', '5': 'Password protected'},
}
FILE_TOKEN = 'file-token-xyz'


class H(BaseHTTPRequestHandler):
  def log_message(self, *a):
    pass

  def send(self, code, body=None, ctype='application/json', headers=None):
    data = b'' if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode())
    self.send_response(code)
    if body is not None:
      self.send_header('Content-Type', ctype)
    self.send_header('Content-Length', str(len(data)))
    for k, v in (headers or {}).items():
      self.send_header(k, v)
    self.end_headers()
    self.wfile.write(data)

  def authed(self):
    return self.headers.get('Authorization') == f'Bearer {TOKEN}'

  def body(self):
    n = int(self.headers.get('Content-Length') or 0)
    return self.rfile.read(n) if n else b''

  def static(self, root, rel, extra=None):
    p = (root / rel).resolve()
    if not str(p).startswith(str(root.resolve())) or not p.is_file():
      return self.send(404, {'error': 'not found'})
    types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
             '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.m3u8': 'application/vnd.apple.mpegurl',
             '.ts': 'video/mp2t', '.txt': 'text/plain'}
    self.send(200, p.read_bytes(), types.get(p.suffix, 'application/octet-stream'), extra)

  def do_GET(self):
    u = urlparse(self.path)
    path, q = u.path, parse_qs(u.query)
    if path == '/desk':
      return self.send(308, b'', 'text/plain', {'Location': '/desk/'})
    if path.startswith('/desk/'):
      rel = path[len('/desk/'):] or 'index.html'
      return self.static(DESK, rel, {'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff'})
    if path.startswith('/static/'):
      # Private video files need the file key, as PeerTube requires.
      if path != '/static/thumb.jpg' and 'audio' in path or path.startswith('/static/hls/'):
        if VIDEOS[UUID]['privacy']['id'] not in (1, 2) and q.get('videoFileToken', [None])[0] != FILE_TOKEN:
          return self.send(403, {'error': 'file token required'})
        if path.endswith('.m3u8') and q.get('reinjectVideoFileToken'):
          text = (STATIC / path[len('/static/'):]).read_text()
          text = re.sub(r'^(master\d+\.ts)$', rf'\1?videoFileToken={FILE_TOKEN}', text, flags=re.M)
          return self.send(200, text.encode(), 'application/vnd.apple.mpegurl')
      return self.static(STATIC, path[len('/static/'):])
    if path == '/__writes':
      return self.send(200, WRITES)
    if path == '/api/v1/oauth-clients/local':
      return self.send(200, {'client_id': 'cid', 'client_secret': 'csecret'})
    m = re.match(r'^/api/v1/videos/(categories|licences|languages|privacies)$', path)
    if m:
      return self.send(200, LOOKUPS[m.group(1)])
    if not self.authed():
      return self.send(401, {'error': 'Token is invalid', 'code': 'invalid_token'})
    if path == '/api/v1/users/me':
      return self.send(200, {'username': 'root', 'account': {'displayName': 'Root'},
                             'videoChannels': [{'id': 1, 'displayName': 'Root channel'}, {'id': 2, 'displayName': 'CCN Lessons'}]})
    if path == '/api/v1/users/me/videos':
      data = list(VIDEOS.values())
      return self.send(200, {'total': len(data), 'data': data})
    m = re.match(r'^/api/v1/videos/([\w-]+)(/chapters|/captions)?$', path)
    if m and m.group(1) in VIDEOS:
      vid, sub = m.group(1), m.group(2)
      if sub == '/chapters':
        return self.send(200, {'chapters': CHAPTERS[vid]})
      if sub == '/captions':
        return self.send(200, {'total': len(CAPTIONS[vid]), 'data': CAPTIONS[vid]})
      return self.send(200, VIDEOS[vid])
    self.send(404, {'error': 'not found'})

  def do_POST(self):
    path = urlparse(self.path).path
    raw = self.body()
    if path == '/api/v1/users/token':
      f = parse_qs(raw.decode())
      g = lambda k: f.get(k, [''])[0]
      if g('client_id') != 'cid' or g('client_secret') != 'csecret':
        return self.send(400, {'error': 'Invalid client: client is invalid'})
      if g('grant_type') == 'password' and g('username') == 'root' and g('password') == 'test':
        return self.send(200, {'access_token': TOKEN, 'refresh_token': 'r', 'expires_in': 86400, 'token_type': 'Bearer'})
      return self.send(400, {'error': 'Invalid grant: user credentials are invalid', 'code': 'invalid_grant'})
    if not self.authed():
      return self.send(401, {'error': 'Token is invalid'})
    if path == '/api/v1/users/revoke-token':
      return self.send(200, {})
    m = re.match(r'^/api/v1/videos/([\w-]+)/token$', path)
    if m:
      return self.send(200, {'files': {'token': FILE_TOKEN, 'expires': '2099-01-01'}})
    self.send(404, {'error': 'not found'})

  def do_PUT(self):
    path = urlparse(self.path).path
    if not self.authed():
      return self.send(401, {'error': 'Token is invalid'})
    raw = self.body()
    ctype = self.headers.get('Content-Type', '')
    m = re.match(r'^/api/v1/videos/([\w-]+)(/chapters)?$', path)
    if not m or m.group(1) not in VIDEOS:
      return self.send(404, {'error': 'not found'})
    vid = m.group(1)
    if m.group(2):
      body = json.loads(raw)
      for c in body['chapters']:
        assert isinstance(c['timecode'], int) and 1 <= len(c['title']) <= 100, c
      CHAPTERS[vid] = body['chapters']
      WRITES.append({'what': 'chapters', 'video': vid, 'body': body})
      return self.send(204)
    if ctype.startswith('multipart/form-data'):
      msg = BytesParser(policy=email_default).parsebytes(b'Content-Type: ' + ctype.encode() + b'\r\n\r\n' + raw)
      part = next(p for p in msg.iter_parts() if p.get_param('name', header='content-disposition') == 'thumbnailfile')
      WRITES.append({'what': 'thumbnail', 'video': vid, 'filename': part.get_filename(), 'type': part.get_content_type(),
                     'bytes': len(part.get_payload(decode=True))})
      return self.send(204)
    body = json.loads(raw)
    v = VIDEOS[vid]
    for k, val in body.items():
      if k == 'name': v['name'] = val
      elif k == 'description': v['description'] = val
      elif k == 'tags': v['tags'] = val
      elif k == 'licence': v['licence'] = {'id': val, 'label': LOOKUPS['licences'].get(str(val), 'Unknown')}
      elif k == 'privacy': v['privacy'] = {'id': val, 'label': LOOKUPS['privacies'][str(val)]}
      elif k == 'category': v['category'] = {'id': val, 'label': LOOKUPS['categories'].get(str(val), 'Unknown')}
      elif k == 'language': v['language'] = {'id': val, 'label': LOOKUPS['languages'].get(str(val), 'Unknown')}
      elif k == 'channelId': v['channel'] = {'id': val, 'displayName': {1: 'Root channel', 2: 'CCN Lessons'}[val]}
    WRITES.append({'what': 'video', 'video': vid, 'body': body})
    self.send(204)


ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
