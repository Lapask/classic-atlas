# Classic Atlas

A zoomable atlas of every map in MapleStory Classic World: mobs, NPCs, portals, scrolls and routes, on one page.
See it at **[classicatlas.pages.dev](https://classicatlas.pages.dev)**, or build it yourself from your own copy of the game.

**No game files are in this repository.** It has the page, the layout, and a script that makes the pictures and
lists on your computer, from the game you have installed.

> **Use it at your own risk.** This is an unofficial fan project. It isn't made, approved or supported by Nexon.
> Reading the game's data files may go against its terms of service, and nobody here can promise how Nexon sees
> it. Read [what the script does](#what-the-script-does) and decide for yourself. The consequences, for your account
> too, are your own. There is no warranty.

## Run it

You need the game installed and fully updated, [Node.js](https://nodejs.org) 20 or newer, and about 1 GB of free space.

1. Get this repository: the green **Code** button, then **Download ZIP**, and unpack it. Or use `git clone`.
2. Open a terminal in its folder: on a Mac, right-click the folder in Finder and choose **New Terminal at Folder**.
   On Windows, right-click inside the folder and choose **Open in Terminal**.
3. Install the one thing it needs, an image library called [sharp](https://sharp.pixelplumbing.com):

   ```bash
   npm install
   ```

4. Quit the game and its launcher, then build. It says what it is about to do and waits for your yes.

   ```bash
   node atlas.mjs build
   ```

5. Open the page: run this, then go to <http://127.0.0.1:8420>.

   ```bash
   node atlas.mjs serve
   ```

The first build takes several minutes. Later ones are quicker, since pictures that didn't change are kept.

### If the game isn't found

The script looks in the usual places on macOS, Windows and Linux. If yours is elsewhere, name the folder the game is
in, or its `Data` folder:

```bash
node atlas.mjs build --data "D:\Games\Nexon\Library\maplestorycw"
```

| System | Where it looks | Tested |
| --- | --- | --- |
| macOS | `~/Library/Application Support/MapleStoryNA/Bottles/*/drive_c/Nexon/Library/maplestorycw` | yes |
| Windows | `Nexon\Library\maplestorycw` on each drive, in `Program Files`, and in `Games` | not yet |
| Linux | the same folder inside Wine and Bottles prefixes | not yet |

If it works for you on Windows or Linux, or doesn't, please [open an issue](../../issues).

## What the script does

It prints this with the exact folder, files and sizes every time, before doing anything. `--dry-run` prints it and stops.

**It does**

- Copy about a dozen plain `.wz` data files (some 150 MB) from the game's `Data` folder into `work/temp`, inside this
  folder. Which ones, and what each is for, is the list at the top of [build/copy.mjs](build/copy.mjs).
- Work only on those copies, and delete them when the build ends, also if it fails or you stop it. If the computer
  itself goes down midway, the next build deletes what was left.
- Keep only what the page uses, in `work/site`: pictures as WebP, and text (JSON) with names, sizes, spots and links.
- Look at the list of running programs, the way Task Manager or Activity Monitor does, before starting and before
  each file. If the game, its launcher or its background programs are open, it stops.

**It doesn't**

- Change, move, rename, delete or add anything in the game's folder. Files there are opened for reading only.
- Touch the running game, its memory, its network traffic or its anti-cheat software.
- Break encryption. Encrypted packs are never copied or opened, and a data file in an unexpected format stops the build.
- Send anything anywhere, or write outside this folder. (`npm install` downloads sharp, as any Node project would.)

Everything it makes is in `work/`. To remove it all, use `node atlas.mjs clean`, or delete the folder.

**Don't upload or share what you build.** The pictures and names in `work/` are the publisher's, not yours or ours.

## After a game update

```bash
node atlas.mjs update
```

This builds again and lists the maps, mobs and NPCs that are new, changed or gone. New mobs and NPCs show up on their
maps by themselves. A **new map** has no place in the layout yet, so it is hidden and put in the block of unused maps
at the bottom right. To place it:

1. In the page, turn on **Hidden maps** and **Edit mode** in Options.
2. Point at the map and press <kbd>X</kbd> to show it, then drag it where it belongs.
3. **Export edits**, and build with them (below).

If the update changed the file format, the build stops and says so instead of guessing.

## Your own layout and settings

Both come from the page and stay on your computer, in `custom/`.

**Edits:** turn on Edit mode, move maps, lines and banners, hide what you don't want, then use **Export edits**:

```bash
node atlas.mjs build --edits ~/Downloads/classic-atlas-edits.json
```

**Default settings:** set up Options as you like, then use **Export** there. They become the starting settings, and what
**Reset** goes back to:

```bash
node atlas.mjs build --settings ~/Downloads/classic-atlas-settings.json
```

They are used for every build after that, too. Each new edits file adds to the earlier ones; a new settings file replaces
the old one. `--reset` forgets them all.

To write edits into the layout itself (the files in `data/`), use `node atlas.mjs merge <edits file>`.

**Background and icons:** this repository comes with a plain drawn sky, land and icon. To use your own, put files named
`background.sky.webp`, `background.clouds.webp`, `background.islands.webp` or `icon-192.png` (and so on) in a folder named
`art/`, and build again.

## What is where

| Folder | What it has |
| --- | --- |
| `atlas.mjs` | the script you run |
| `build/` | finding, copying and reading the game's files, and making the pictures |
| `viewer/` | the page: `src/*.js` are joined in order into one file, plus styles and HTML |
| `data/` | the layout: where each map sits, hand-added portals and lines, banners, corrections |
| `site/` | for hosting a copy: scrambling, robots.txt, the worker ([HOSTING.md](HOSTING.md)) |
| `test/`, `tools/` | tests that don't need the game, and the check that keeps game files out of git |
| `work/`, `custom/`, `art/` | yours: never put in git |

After changing something in `viewer/`, `node atlas.mjs page` puts the page together again without the game files.

## Thanks

[MeowDB](https://meowdb.com/), whose research and organization helped in planning and developing this atlas.

## License

The code and layout are free software under the [GNU AGPL, version 3 or later](LICENSE): use, change and share them, but
if you share or host a changed version, its source must be available under the same license.

That covers this repository only. MapleStory, its pictures, names and data belong to Nexon and are neither
included nor licensed here. See [NOTICE.md](NOTICE.md).

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md).
