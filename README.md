# Intrigue

Plan the story of a game as a map of chapters, scenes, choices and pictures, together with your team, also without a network. Free, for Windows.

**[Download for Windows](https://github.com/SunlayGGX/intrigue/releases/latest/download/Intrigue-setup.exe)** · [Web site](https://sunlayggx.github.io/intrigue/)

![The map of a story: sections as colored sheets, scenes as cards, and a red line that follows the player](docs/img/map.webp)

## What it does

| | |
|---|---|
| **Map** | A story has chapters, a chapter has sections, a section has scenes. Sections are sheets, scenes are cards, the red line is the way of the player. Drag a card to move the scene. Pull a line out of an answer to say where it leads. |
| **Scenes** | Mandatory or optional, can be cut or not, gaps to fill later, endings, tentpoles, tension, tags. A new scene starts with the tension and the location of the scene before it. |
| **Who, where, why, learns** | Short answers on top of a scene, so that the text does not have to give them. Characters stay from one page to the next until you say that they leave, and follow the answers of the player: somebody who only joins after one answer is marked so in the scenes after it. Locations are set page by page. *Learns* lists what the player picks up in the scene, and whether a tutorial teaches it. |
| **Characters, locations, side notes** | Always under the outline. Rest the mouse on a name for a card, click for its page, with text, moodboard and comments, a way back to your scene and arrows to the next one. A location has a type (town, dungeon, safe area, anything) and a list of facilities that must be found there. A character has titles, pseudonyms, something that only they would say, an identity (middle and last name, age, race, height, eyes, or any other detail), and subjects such as looks, voice, habits, likes or dislikes: add the ones you need, the others do not show. *Show on the map* lights up the scenes of a character or a location. |
| **Second window** | For two screens, off until you turn it on in the settings: a click on a name shows it in a window of its own, to read, while your scene stays open. |
| **Names in the text** | Names, last names and pseudonyms of characters, and names of locations and monsters, are found wherever you write: texts, one-line fields, notes and comments. A faint line marks them, a click shows who or what it is, and they are never typos. |
| **Typos** | A red line under every word that is in no English or French dictionary, wherever you write. The dictionaries come with the app: no server and no internet needed. Right-click for the right word, or to add yours. |
| **Glossary** | Right-click a word, *Add definition*: its meaning in this story, its other forms, and text or pictures if you want. It is then found in every text, and comes before the dictionary. The list goes from A to Z, under its letters. |
| **Bestiary** | A page for each monster: its rank (BOSS, FOE or Normal), its type, a description, its lore, pictures, inspiration and comments. From A to Z like the glossary, and found in every text under each of its names. |
| **Explanatory side notes** | Select words or a sentence and press <kbd>Ctrl</kbd> <kbd>E</kbd>, or right-click them, to say why something happens, without putting it in the story. On any line of any page: texts, titles, quotes, answers, the details of a character or a location. Readers see a small sign, and open it only if they want to (<kbd>E</kbd> opens all of them). The words of a side note can have side notes too. The keys can be changed in the settings. |
| **Definitions and questions** | Right-click a word for its *Definition*. Right-click a word or a sentence for *What does it mean?*: a chat explains it from the scenario. See [Writing assistant](#writing-assistant). |
| **Title and summary** | *Suggest*, above the title of a page: the model reads the page and proposes a title and one line. Empty fields are filled, written ones only change when you say *Replace*. |
| **Before the story** | One page for what happened before the first scene. It opens the story in the reader, and its characters are there when the story starts. |
| **Choices** | An answer can open scenes, or only change a passage inside a later scene. |
| **Outline** | The whole tree on the left. Close the chapters and sections you do not need now, drag to reorder, right-click to open, add, split or delete. |
| **Rhythm** | The tension of the story over its tentpoles (three acts, hero's journey, four parts, or your own), and a list of the places where it sags. |
| **Reader** | Full screen, one idea at a time, with pictures and playable choices. A short version in one line per scene. The whole story shows that line only for a page without a text. A version with only what is new to you. Notes filtered for art, level design or sound. Characters, locations, monsters and side notes open beside the story with <kbd>C</kbd>. |
| **Pages** | Bold, italic, fonts, sizes, colors, links, lists, pictures and videos in the text. Type `/Mira: ` at the start of a line for dialogue. Enter starts the line of the next character who is in the scene. Actions go in brackets inside a line, or on a line of their own: Enter on an empty line. Click the name above a line to give it to another character. Copied lines keep the name of who says them, also in other programs. Undo and redo everywhere. |
| **Inspiration** | Paste links on any page: stories, chapters, sections, scenes, characters, locations, monsters, words and side notes. A YouTube video gets its title and picture, and plays right there: from a start to an end that you choose, once or again and again. Or keep it as a link. Readers see the videos with the title of the scene. |
| **Moodboards, notes, comments** | On every story, chapter, section, scene, character, location and monster. Comments also on selected words. |
| **Search** | Scenes, characters, locations, monsters, text, notes, comments and tags, with <kbd>Ctrl</kbd> <kbd>K</kbd>. |
| **Team** | Live work with names and cursors. Offline work is merged later. The top bar says when your work was last synced and saved, and *Save now* (<kbd>Ctrl</kbd> <kbd>S</kbd>) asks the server to save at once. Light, dark and system appearance. |

![The reader: a question to the player, next to the picture of the scene](docs/img/choice.webp)

## Install

Run `Intrigue-setup.exe` (Windows 10 version 1809 or later, 64-bit) for everyone or only for you. The installer is not signed: if Windows says "Windows protected your PC", choose **More info**, then **Run anyway**.

It asks what the computer is for:

- **Server**: one computer of the team. It keeps the master database in the folder that you choose, and you can write on it too. Closing the window leaves it serving, next to the clock.
- **Client**: everybody else. Paste the invitation from the server (Settings, *Invite your team*), or skip it and work alone.

To change the role later, run the installer again.

Without questions: `Intrigue-setup.exe /VERYSILENT /ALLUSERS /ROLE=server /DATA="D:\Stories" /TASKS="desktopicon,firewall"`.

**Updates** install by themselves when you close Intrigue. It looks for a new version on GitHub when it starts and every four hours, downloads it, and checks it against the checksum published there. A server installs it when you close its window, and goes on serving. **Settings, Check for updates** does it at once and brings you back; you can also keep only that button. If Intrigue was installed for everyone, Windows asks for permission each time.

Uninstall from Windows Settings, Apps. The database of a server is never deleted. The copy of a client is deleted only if you say yes.

## Writing assistant

Typos are marked without it. A language model on the server can also check grammar, vocabulary and words that exist but are wrong there, in English and French, explain passages of the scenario, and propose titles and summaries. It is free, optional, and runs only on your server: clients have nothing to install. Pick it in **Settings, Writing assistant** on the server:

| Model | Download | Quick with a graphics card of | English mistakes | French mistakes | Wrong alarms |
|---|---|---|---|---|---|
| Gemma 4 26B | 14.4 GB | 16 GB | 21 of 21 | 20 of 21 | 1 |
| **Gemma 4 12B** (recommended) | 7.0 GB | 10 GB | 20 of 21 | 20 of 21 | 1 |
| Gemma 4 E2B | 3.3 GB | 4 GB | 19 of 21 | 17 of 21 | 3 |

Our own small test: 36 sentences with mistakes, as a writer makes them, and 58 correct texts. Found and corrected. The model reads its own corrections of grammar and wording a second time, and leaves out those that are only another way to say it, or that say something else. With less graphics memory the models also work, more slowly. Without a graphics card, the small one took 7 to 25 seconds for the first reading of a paragraph, on four processor threads. The second one only comes when there is something to correct.

- Mistakes are underlined for you alone, wherever you write: texts, one-line fields, notes and comments. Click one to correct it, or to leave it as it is.
- An explanation always says that it is an interpretation, that it can be wrong, and to check with the person who wrote the story. The model reads the glossary, the characters, the monsters, the scenes and the explanatory side notes for it. Up to five chats stay open. A closed chat is gone.

**What leaves your network:** the question to GitHub for a new version (you can turn that off), the download of the engine ([llama.cpp](https://github.com/ggml-org/llama.cpp)) and of the model, once, and the one word that you look up in [Wiktionary](https://www.wiktionary.org) with *Definition* (you can turn that off). A YouTube link that you add sends the id of the video to YouTube, for its title and picture; playing it loads the player of YouTube. Names of your characters, locations and monsters are never looked up. The text of your story, your questions and the answers stay between your computers and your server.

## How the team shares work

- Everybody has the whole story and all pictures. Changes are sent at once when online, and kept on the computer when not.
- The server writes its database every 5 minutes (Settings) when somebody asks with *Save now*, and when it closes, not at every change. If it is switched off abruptly, connected clients still have those minutes and give them back.
- After work apart, every field is merged on its own, and texts are merged paragraph by paragraph, then word by word. If two people changed the same thing, the version of the team stays visible, and **to settle** at the top shows both.
- The connection is encrypted. The invitation holds the address, the fingerprint of the server and the key of the team: whoever has it can read and change everything. *Replace the invitation* locks out everybody who has the old one.
- Update every computer of the team to the same version: an old one does not show what a new one can do, such as the bestiary or the subjects of a character.
- Clients must be able to reach the server: same network, VPN, or an open port (4790 unless you change it).

The database is a folder:

```
stories/stories.bin     the stories (Yjs document)
media/images, videos    every picture and video, named by its content
server/identity.json    certificate and key of the server: keep it private
assistant               the engine and the models, if you downloaded one: no need to back it up
```

To back it up, copy the folder.

## Limits

- One key for the whole team: no accounts and no read-only access.
- No history of old versions of a text. Deleted pages can be restored.
- Pictures that are no longer used stay in the database.
- The model makes mistakes: it misses some, and sometimes marks a correct sentence. It does not read names, titles of characters and tags.
- The interface is in English. The installer also speaks French.

## Build it

Node 24 and, for the installer, [Inno Setup 6](https://jrsoftware.org/isdl.php).

```
npm install
npm test                 # merging, story flow, server, clients and assistant over real sockets
npm run package:win      # release/Intrigue-setup.exe     (-- --dir: only the app)
node tests/app/together.mjs   # also write.mjs, talk.mjs, words.mjs, look.mjs: drive the packaged app (INTRIGUE_EXE)
```

`src/core` holds the story model and the merge, `src/main` the server, the client link and the window, `src/ui` the interface. MIT License.

The installer carries three files of the Microsoft Visual C++ runtime for the engine. Downloaded only if you ask for it: llama.cpp (MIT License) and Gemma 4 by Google (Apache License 2.0). Definitions come from Wiktionary (CC BY-SA).
