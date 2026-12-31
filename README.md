# Intrigue

Plan the story of a game as a map of chapters, scenes, choices and pictures, together with your team, also without a network. Free, for Windows.

**[Download for Windows](https://github.com/SunlayGGX/intrigue/releases/latest/download/Intrigue-setup.exe)** · [Web site](https://sunlayggx.github.io/intrigue/)

![The map of a story: sections as colored sheets, scenes as cards, and a red line that follows the player](docs/img/map.webp)

## What it does

| | |
|---|---|
| **Map** | A story has chapters, a chapter has sections, a section has scenes. Sections are sheets, scenes are cards, the red line is the way of the player. Drag a card to move the scene. Pull a line out of an answer to say where it leads. |
| **Scenes** | Mandatory or optional, can be cut or not, gaps to fill later, endings, tentpoles, tension, tags. |
| **Who, where, why, learns** | Short answers on top of a scene, so that the text does not have to give them. Characters stay from one page to the next until you say that they leave, and follow the answers of the player: somebody who only joins after one answer is marked so in the scenes after it. Locations are set page by page. *Learns* lists what the player picks up in the scene, and whether a tutorial teaches it. |
| **Characters, locations, side notes** | Always under the outline. Open one in place, several at once, or as a page with text, moodboard and comments. A location has a type (town, dungeon, safe area, anything) and a list of facilities that must be found there. A character can have pseudonyms. *Show on the map* lights up the scenes of a character or a location. |
| **Names in the text** | Names and pseudonyms of characters, and names of locations, are found while you write. A faint line marks them, a click shows who or what it is, and the spell checker leaves them alone. |
| **Before the story** | One page for what happened before the first scene. It opens the story in the reader, and its characters are there when the story starts. |
| **Choices** | An answer can open scenes, or only change a passage inside a later scene. |
| **Outline** | The whole tree on the left. Close the chapters and sections you do not need now, drag to reorder, right-click to open, add, split or delete. |
| **Rhythm** | The tension of the story over its tentpoles (three acts, hero's journey, four parts, or your own), and a list of the places where it sags. |
| **Reader** | Full screen, one idea at a time, with pictures and playable choices. A short version in one line per scene. A version with only what is new to you. Notes filtered for art, level design or sound. Characters, locations and side notes open beside the story with <kbd>C</kbd>. |
| **Pages** | Bold, italic, fonts, sizes, colors, links, lists, pictures and videos in the text. Type `/Mira: ` at the start of a line for dialogue. Undo and redo everywhere. |
| **Moodboards, notes, comments** | On every story, chapter, section, scene, character and location. Comments also on selected words. |
| **Search** | Scenes, characters, locations, text, notes, comments and tags, with <kbd>Ctrl</kbd> <kbd>K</kbd>. |
| **Team** | Live work with names and cursors. Offline work is merged later. The top bar says when your work was last synced and saved, and *Save now* (<kbd>Ctrl</kbd> <kbd>S</kbd>) asks the server to save at once. Light, dark and system appearance. |

![The reader: a question to the player, next to the picture of the scene](docs/img/choice.webp)

## Install

Run `Intrigue-setup.exe` (Windows 10 version 1809 or later, 64-bit) for everyone or only for you. The installer is not signed: if Windows says "Windows protected your PC", choose **More info**, then **Run anyway**.

It asks what the computer is for:

- **Server**: one computer of the team. It keeps the master database in the folder that you choose, and you can write on it too. Closing the window leaves it serving, next to the clock.
- **Client**: everybody else. Paste the invitation from the server (Settings, *Invite your team*), or skip it and work alone.

To change the role later, run the installer again.

Without questions: `Intrigue-setup.exe /VERYSILENT /ALLUSERS /ROLE=server /DATA="D:\Stories" /TASKS="desktopicon,firewall"`.

**Settings, Check for updates** downloads the new version, checks it against the checksum published by GitHub, installs it silently and comes back. With an install for everyone, Windows asks for permission once.

Uninstall from Windows Settings, Apps. The database of a server is never deleted. The copy of a client is deleted only if you say yes.

## How the team shares work

- Everybody has the whole story and all pictures. Changes are sent at once when online, and kept on the computer when not.
- The server writes its database every 5 minutes (Settings) when somebody asks with *Save now*, and when it closes, not at every change. If it is switched off abruptly, connected clients still have those minutes and give them back.
- After work apart, every field is merged on its own, and texts are merged paragraph by paragraph, then word by word. If two people changed the same thing, the version of the team stays visible, and **to settle** at the top shows both.
- The connection is encrypted. The invitation holds the address, the fingerprint of the server and the key of the team: whoever has it can read and change everything. *Replace the invitation* locks out everybody who has the old one.
- Update every computer of the team to the same version: an old one does not show what a new one can do, such as characters and locations.
- Clients must be able to reach the server: same network, VPN, or an open port (4790 unless you change it).

The database is a folder:

```
stories/stories.bin     the stories (Yjs document)
media/images, videos    every picture and video, named by its content
server/identity.json    certificate and key of the server: keep it private
```

To back it up, copy the folder.

## Limits

- One key for the whole team: no accounts and no read-only access.
- No history of old versions of a text. Deleted pages can be restored.
- Pictures that are no longer used stay in the database.
- The interface is in English. The installer also speaks French.

## Build it

Node 24 and, for the installer, [Inno Setup 6](https://jrsoftware.org/isdl.php).

```
npm install
npm test                 # merging, story flow, server and clients over real sockets
npm run package:win      # release/Intrigue-setup.exe     (-- --dir: only the app)
node tests/app/together.mjs   # also write.mjs, look.mjs: drive the packaged app (INTRIGUE_EXE)
```

`src/core` holds the story model and the merge, `src/main` the server, the client link and the window, `src/ui` the interface. MIT License.
