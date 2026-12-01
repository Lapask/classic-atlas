# Contributing

Bug reports, fixes and layout corrections are welcome.

**Never put game files, or anything made from them, in an issue, a pull request or a commit.** That means no sprites, map
pictures, screenshots of the page, data files or dumps. Describe the spot instead: the map's name and number is enough.
A check on every push refuses pictures, data files, keys and personal paths. To run it before each of your commits:

```bash
git config core.hooksPath tools/hooks
```

- **Layout:** edit in the page, export, then `node atlas.mjs merge <file>`, and send the changes to `data/`.
- **Code:** run `npm test` and `node tools/guard.mjs`. The tests don't need the game. Plain JavaScript, no build tools;
  please keep it that way. The files in `viewer/src` are joined in order and share one scope.
- **Not welcome:** anything that reads a running game, gets round its protection, or opens encrypted files.

What you send is shared under the AGPL, like the rest. GitHub can hide your email address from commits: Settings, Emails,
"Keep my email addresses private".
