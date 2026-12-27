/**
 * semantic-release: the version follows the Conventional Commits merged into main (fix → patch,
 * feat → minor, a breaking change → major), and CHANGELOG.md is written from them.
 * @type {import('semantic-release').GlobalConfig}
 */
module.exports = {
  branches: ['main'],
  tagFormat: 'v${version}',
  plugins: [
    ['@semantic-release/commit-analyzer', { preset: 'conventionalcommits' }],
    [
      '@semantic-release/release-notes-generator',
      {
        preset: 'conventionalcommits',
        // The repository takes no issues, so nothing in a commit message is the number of one.
        // Left to itself, the parser takes a "#" with letters or digits after it for an issue: a
        // colour named in a message came out in the notes as an issue that the commit closed.
        parserOpts: { issuePrefixes: null },
      },
    ],
    ['@semantic-release/changelog', { changelogFile: 'CHANGELOG.md', changelogTitle: '# Changelog' }],
    ['@semantic-release/npm', { npmPublish: false }],
    [
      '@semantic-release/git',
      {
        assets: ['CHANGELOG.md', 'package.json', 'package-lock.json'],
        message: 'chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}',
      },
    ],
    ['@semantic-release/github', { successComment: false, failComment: false, releasedLabels: false }],
  ],
};
