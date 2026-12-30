# How Coreloom Terminal must feel

People spend their day in it, beside a terminal they already like. It has to be as good as that one, and
better at one thing: knowing which space needs them. Every pull request that changes a screen is checked
against this page.

The times are targets. Measure them, write the result in the pull request, and change a target here only
with the reason.

## 1. The terminal is a real one

- **Every key reaches the tool.** Ctrl+C, Ctrl+R, Escape, Tab, the arrows with their modifiers, Alt.
  A shortcut of the app never takes a key that a shell or Claude Code uses.
- **Shift+Enter makes a new line** in Claude Code. In tmux this needs `extended-keys on` and
  `terminal-features 'xterm*:extkeys'`, and the page has to send the right sequence: xterm.js sends a
  plain Enter by default.
- **Copy and paste work as elsewhere.** Selecting with the mouse, copying what a tool puts in the
  clipboard (OSC 52), pasting several lines without running them (bracketed paste). A paste of 10,000
  lines arrives whole.
- **An image can be pasted or dropped**, as in a local Claude Code: it goes in the space, and the tool
  receives it.
- **Scrolling goes through the whole history**, with the wheel, the trackpad and a finger, both in a
  shell and in the full-screen mode of Claude Code.
- **Links can be opened**, plain addresses and OSC 8. Only `http` and `https`.
- **It can be searched**, and the text size can be changed. Both are remembered.
- **What people type shows at once**: less than 50 ms more than a terminal of the same machine, for 95%
  of the keys, while three other spaces are writing.
- **It never blinks nor jumps**, when it connects again or changes size.

## 2. One always knows who needs them

- The spaces that need someone come first, everywhere: list, side bar, phone.
- The title of the page and its icon say how many wait, so that a tab in the background is enough.
- A notification says which space and why, and leads to it. Nothing is sent for the space being looked
  at.
- A new state shows in less than a second, without loading the page again.
- The state is a word and a shape, never a colour alone.

## 3. Nothing is slow without saying so

- Any action answers in less than 100 ms, even if only to say that it started.
- Opening a running space: less than a second. A paused one: less than three.
- What takes longer says what it is doing: "Cloning coreloom-crew", never a wheel alone.
- Building the image takes minutes the first time: show its steps, and let people leave the page.

## 4. Nothing is lost

- Closing the page, a lost network, a browser that restarts: the same screen comes back.
- A page that opens again comes back to the same space and the same tab.
- Deleting a space says what was not pushed, by name. It is the only confirmation of the app that needs
  more than one click.
- Pausing never asks: it can be undone.

## 5. The hands stay on the keyboard

- Everything can be done without a mouse. The command palette goes to any space, creates one and runs
  any action.
- Going to the next space that needs someone takes one shortcut.
- With the focus in the terminal, only a few shortcuts belong to the app. Choose them once, try them in
  Chrome, Firefox and Safari, on Linux, macOS and Windows, and list them in the app: browsers keep some
  for themselves, such as Ctrl+T, Ctrl+N and Ctrl+W.
- One shortcut always leaves the terminal, for people who do not use a mouse, and the screen says which.

## 6. Creating a space is quick

- From a task of Crew: two clicks. The rest is filled in, and can be changed.
- The last choices are proposed again: tool, configuration, projects.
- Each field says what will happen, not how it works.

## 7. An error says what to do

- What happened, why if it is known, and the next step, in plain words.
- The first ones to write: E2B is stopped, a token that expired or cannot push, no memory left, the limit
  of spaces is reached, sign-in or limit of Claude Code, Crew or UML that does not answer.
- An app that is stopped removes what depends on it, never the rest of the screen.

## 8. It works on a phone, and for everyone

- On a phone: see who waits, read, answer. The keys a phone does not have are on the screen.
- WCAG 2.1 AA, in both themes, checked with axe on every screen. The text of the terminal can be read by
  a screen reader.
- English and French, with nothing cut.

## How to check it

- The rules of parts 1 to 4 have tests in a browser, on real terminals.
- Before a pull request that touches the terminal: use Claude Code in it for ten minutes, in a real
  space.
- Compare with the terminal you use every day. What is worse there is a bug here.
