BLIND CORNER, ARCADE DEMO
One web page with one game mode: Zombies, alone, played for a score.
No download, no account. It loads nothing else from the internet.

ADDRESS
https://sheetghostdev.github.io/Blind-Corner/arcade/
Link to it, do not copy it. Then your machine always has the newest version.

PUT IT ON A MACHINE
<iframe id="blindcorner"
  src="https://sheetghostdev.github.io/Blind-Corner/arcade/"
  allow="autoplay; gamepad; fullscreen"
  style="border:0;width:800px;height:600px"></iframe>

Any size from about 480x360 up, wide or 4:3. It can change size while playing.

If you use sandbox, use this:
  sandbox="allow-scripts allow-same-origin allow-pointer-lock"
- Without allow-pointer-lock the mouse still works, but differently: the
  further it is from the middle, the faster you turn. The arrow keys turn too.
- Without allow-same-origin the high scores are gone when the page closes.

GOOD TO KNOW
- The keys only work while the frame has the focus. A click into the game does
  that, or frame.focus() from your page.
- Sound starts with the first click or key inside the game.
- The game pauses by itself when the frame loses the focus or the tab is hidden.
- Keys pressed in the game do not scroll your page.
- In play the browser holds the mouse. Escape gives it back and pauses. On the
  title or the result screen Escape sends you the message "exit" (below), so
  you can walk the visitor away from the machine.
- On phones the game asks for full screen when it starts, if you allow it.
  There is no Escape key there: give your page its own close button.
  Held upright, a phone shows "Turn your phone sideways".

MESSAGES (you can ignore all of this)
The game tells your page what happens:

  window.addEventListener('message', e => {
    if (e.origin !== 'https://sheetghostdev.github.io') return;
    if (!e.data || e.data.game !== 'blind-corner') return;
    // e.data = {game, type, score, wave, kills, best}
    if (e.data.type === 'exit') { /* close the machine */ }
  });

  With sandbox and no allow-same-origin, e.origin is the text "null".

  type is one of
    ready    the title screen is up
    start    a run began
    pause    paused
    resume   goes on
    over     the run ended, with the final score
    exit     Escape on the title or the result screen

You can tell the game:

  document.getElementById('blindcorner').contentWindow
    .postMessage({type: 'pause'}, '*');

  type is one of: pause, resume, mute, unmute, start

PICTURES
cover.png     800x600, for the machine's screen while nobody plays
marquee.png   1024x256, for the sign on top
Both are at the same address, for example .../Blind-Corner/arcade/cover.png
