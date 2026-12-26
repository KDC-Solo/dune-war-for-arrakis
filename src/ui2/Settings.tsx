// Settings and saves shared by both modes (the Mahdi and Muad'Dib screens): the hooks that hold
// them and the rows of the More sheet that change them.

import { useEffect, useState } from 'react';
import { Icon } from './icons';
import { useConfirm } from './Confirm';
import { toggleFullscreen, useFullscreen } from './fullscreen';
import { TEXT_SIZES, applyTextSize, readTextSize, type TextSize } from './textSize';
import { readKeepAwake, saveKeepAwake, useKeepAwake, wakeLockAvailable } from './wakeLock';
import { deleteNamedGame, exportState, importLog, importState, listSaves, loadNamedGame, saveNamedGame } from '../ui/persistence';
import { setSoundEnabled, soundEnabled } from '../ui/sound';
import type { Game } from './useGame';

export function useDisplay(setToast: (t: string) => void) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('dwfa.theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [atmosphere, setAtmosphere] = useState(() => {
    try {
      return localStorage.getItem('dwfa.atmosphere') !== 'off';
    } catch {
      return true;
    }
  });
  const [textSize, setTextSize] = useState<TextSize>(readTextSize);
  useEffect(() => applyTextSize(textSize), [textSize]);
  const [keepAwake, setKeepAwake] = useState(readKeepAwake);
  const awakeHeld = useKeepAwake(keepAwake);
  const [sound, setSound] = useState(soundEnabled());
  const fullscreen = useFullscreen();
  const flipFullscreen = async () => {
    if (!(await toggleFullscreen())) setToast('Full screen is not available here');
  };
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('dwfa.theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  useEffect(() => {
    try {
      localStorage.setItem('dwfa.atmosphere', atmosphere ? 'on' : 'off');
    } catch {
      /* ignore */
    }
  }, [atmosphere]);
  return { theme, setTheme, atmosphere, setAtmosphere, textSize, setTextSize, keepAwake, setKeepAwake, awakeHeld, sound, setSound, fullscreen, flipFullscreen, setToast };
}
export type Display = ReturnType<typeof useDisplay>;

export function DisplayRows({ display }: { display: Display }) {
  const { theme, setTheme, atmosphere, setAtmosphere, textSize, setTextSize, keepAwake, setKeepAwake, awakeHeld, sound, setSound, fullscreen, flipFullscreen, setToast } = display;
  return (
    <>
      <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} /> {theme === 'dark' ? 'Day theme' : 'Night on Arrakis'}
      </button>
      <div className="more-brain">
        <span className="more-brain-lbl" id="text-size-lbl"><Icon name="log" size={16} /> Text size</span>
        <div className="seg" role="radiogroup" aria-labelledby="text-size-lbl" data-testid="text-size">
          {TEXT_SIZES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={textSize === t.id}
              className={textSize === t.id ? 'on' : ''}
              style={{ fontSize: `${t.scale}em` }}
              onClick={() => setTextSize(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <button onClick={() => { setSoundEnabled(!sound); setSound(!sound); }}>
        <Icon name="sound" size={16} /> Sound {sound ? 'on' : 'off'}
      </button>
      {fullscreen.available && (
        <button onClick={() => void flipFullscreen()}>
          <Icon name={fullscreen.on ? 'fullscreenExit' : 'fullscreen'} size={16} /> Full screen {fullscreen.on ? 'on' : 'off'}
        </button>
      )}
      {wakeLockAvailable() && (
        <button
          data-testid="keep-awake"
          aria-pressed={keepAwake}
          onClick={() => {
            saveKeepAwake(!keepAwake);
            setKeepAwake(!keepAwake);
            setToast(keepAwake ? 'The screen can sleep again' : 'The screen stays awake while the app is open');
          }}
        >
          <Icon name="sun" size={16} /> Keep screen awake {keepAwake ? (awakeHeld ? 'on' : 'on (tap anywhere to apply)') : 'off'}
        </button>
      )}
      <button onClick={() => setAtmosphere(!atmosphere)}>
        <Icon name="wormsign" size={16} /> Atmosphere {atmosphere ? 'on' : 'off'}
      </button>
    </>
  );
}

export function useSaves(game: Game) {
  const { s } = game;
  const { askText } = useConfirm();
  const exportGame = () => {
    const blob = new Blob([exportState(s, game.log)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dwfa-round${s.round}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const saveGame = async () => {
    const name = await askText({ title: 'Save this game', label: 'Name', initial: `Round ${s.round}` });
    if (name === null) return false; // cancelled
    saveNamedGame(name.trim(), s);
    game.setToast(`Saved "${name.trim()}"`);
    return true;
  };
  return { exportGame, saveGame };
}

/** Export and import rows. `onLoaded`: a different game is on screen now. */
export function FileRows({ game, onLoaded }: { game: Game; onLoaded: () => void }) {
  const { exportGame } = useSaves(game);
  return (
    <>
      <button
        onClick={exportGame}
      >
        <Icon name="download" size={16} /> Export game
      </button>
      <label className="more-import">
        <Icon name="upload" size={16} /> Import game
        <input
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const text = await f.text();
            const next = importState(text);
            if (next) {
              game.loadGame(next, importLog(text));
              onLoaded();
            } else game.setToast('Not a valid saved game file');
          }}
        />
      </label>
    </>
  );
}

export function NamedSaves({ game, onLoaded, onDone }: { game: Game; onLoaded: () => void; onDone: () => void }) {
  const { ask } = useConfirm();
  const { saveGame } = useSaves(game);
  return (
    <>
      <h3 className="ys-h"><Icon name="log" size={15} /> Named saves</h3>
      <div className="more-rows">
        <button
          onClick={async () => {
            if (await saveGame()) onDone();
          }}
        >
          <Icon name="save" size={16} /> Save current game
        </button>
        {listSaves().map((sv) => (
          <div key={sv.name} className="more-save">
            <span>{sv.name}</span>
            <button
              className="as-btn"
              onClick={() => {
                const st = loadNamedGame(sv.name);
                if (st) {
                  game.loadGame(st);
                  onLoaded();
                }
              }}
            >
              Load
            </button>
            <button
              className="as-btn ys-danger"
              onClick={async () => {
                if (await ask({ title: `Delete "${sv.name}"?`, body: 'This saved game is removed from this device.', ok: 'Delete', danger: true })) {
                  deleteNamedGame(sv.name);
                  game.setToast('Deleted');
                  onDone();
                }
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
