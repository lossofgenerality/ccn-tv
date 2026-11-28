// CCN TV Authoring Desk · CCN's defaults, kept in one place so that they are changed here only.
// © Computational Classnotes · CC BY-NC-SA 4.0

// The build: the UTC time of the commit, YYYY.MM.DD-HHMM, stamped before each commit.
export const APP_BUILD = '2026.11.28-0637'

export const CCN_DEFAULTS = {
  // PeerTube's licence 5: Attribution - Non Commercial - Share Alike (packages/models/src/videos/video-licence.enum.ts).
  licenceId: 5,

  // The closing block appended once to a description. Its presence is recognised by the copyright line.
  copyrightLine: '© Computational Classnotes · CC BY-NC-SA 4.0',
  creditsBlock: [
    '---',
    '**Production:** Principal Investigator Lucval · Editors Dara, Lucia · Software FreeFormer · Agent Kirari-chan (キラリちゃん)',
    '',
    '© Computational Classnotes · CC BY-NC-SA 4.0'
  ].join('\n')
}

// PeerTube's limits (server/core/initializers/constants.ts, CONSTRAINTS_FIELDS), checked before saving.
export const LIMITS = {
  name: [ 3, 120 ],
  description: [ 3, 10000 ],
  tags: 5,
  tag: [ 2, 30 ],
  chapterTitle: [ 1, 100 ]
}
