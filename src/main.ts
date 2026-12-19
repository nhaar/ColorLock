const SWF_URL = "./assets/colorLock.swf";
const RUFFLE_BASE = "./ruffle/";

// ---------- Ruffle types (minimal) ----------
type RufflePlayerElement = HTMLElement & {
  load(options: {
    url: string;
    autoplay?: "auto" | "on" | "off";
    unmuteOverlay?: "visible" | "hidden";
    splashScreen?: boolean;
  }): Promise<void>;
};

type RuffleApi = {
  config?: Record<string, unknown>;
  newest?: () => { createPlayer(): RufflePlayerElement } | null;
};

declare global {
  interface Window {
    RufflePlayer?: RuffleApi;
  }
}

// ---------- State ----------

type Phase = "waiting" | "loading" | "playing" | "error";

type State = Readonly<{
  phase: Phase;
  games: number;
  lastAction: string;
}>;

type Action =
  | { type: "ruffle-ready" }
  | { type: "new-game" }
  | { type: "game-loaded" }
  | { type: "load-failed"; error: string }
  | { type: "show-solution" }
  | { type: "restart" };

const initialState: State = { phase: "waiting", games: 0, lastAction: "None" };

const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "ruffle-ready":
      return { ...state };
    case "new-game":
      return { ...state, phase: "loading", games: state.games + 1 };
    case "game-loaded":
      return { ...state, phase: "playing", lastAction: "Started new game" };
    case "load-failed":
      return { ...state, phase: "error" };
    case "show-solution":
      return { ...state, lastAction: "Show solution (not implemented yet)" };
    case "restart":
      return { ...state, lastAction: "Restart attempt (not implemented yet)" };
  }
};

// ---------- pure API ----------

const phaseLabel: Readonly<Record<Phase, string>> = {
  waiting: "Waiting to start",
  loading: "Loading…",
  playing: "Playing",
  error: "Error",
};

const keyToAction = (e: KeyboardEvent): Action | null => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return null;
  switch (e.code) {
    case "Space":
      return { type: "new-game" };
    case "KeyS":
      return { type: "show-solution" };
    case "KeyR":
      return { type: "restart" };
    default:
      return null;
  }
};

/** if an action needs the game to load */
const needsGameLoad = (action: Action): boolean =>
  action.type === "new-game";

// ---------- DOM (effects) ----------

const byId = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

const dom = {
  frame: byId<HTMLDivElement>("game-frame"),
  placeholder: byId<HTMLDivElement>("placeholder"),
  status: byId<HTMLElement>("stat-status"),
  games: byId<HTMLElement>("stat-games"),
  message: byId<HTMLElement>("stat-message"),
};

const render = (state: State): void => {
  dom.frame.dataset.phase = state.phase;
  dom.placeholder.textContent =
    state.phase === "error" ? state.lastAction : phaseLabel[state.phase];
  dom.status.textContent = phaseLabel[state.phase];
  dom.games.textContent = String(state.games);
  dom.message.textContent = state.lastAction;
};

// ---------- Ruffle (effects) ----------

const loadScript = (src: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });

const loadRuffle = async (): Promise<RufflePlayerElement> => {
  // Must be set before ruffle.js runs so it finds its .wasm chunks.
  window.RufflePlayer = { ...window.RufflePlayer, config: { publicPath: RUFFLE_BASE } };
  await loadScript(`${RUFFLE_BASE}ruffle.js`);

  const player = window.RufflePlayer?.newest?.()?.createPlayer();
  if (!player) throw new Error("Ruffle failed to initialise");
  return player;
};

const toMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// ---------- wiring ----------

const start = async (): Promise<void> => {
  let state = initialState;
  let player: RufflePlayerElement | null = null;

  const loadGame = (p: RufflePlayerElement): Promise<void> =>
    p.load({ url: SWF_URL, autoplay: "on", unmuteOverlay: "hidden", splashScreen: false });

  const dispatch = (action: Action): void => {
    state = reduce(state, action);
    render(state);

    if (needsGameLoad(action) && player) {
      loadGame(player).then(
        () => dispatch({ type: "game-loaded" }),
        (e) => dispatch({ type: "load-failed", error: toMessage(e) }),
      );
    }
  };

  render(state);

  window.addEventListener("keydown", (e) => {
    const action = keyToAction(e);
    if (!action) return;
    e.preventDefault();
    // Ignore game-affecting keys until Ruffle is ready.
    if (player) dispatch(action);
  });

  try {
    player = await loadRuffle();
    dom.frame.appendChild(player);
    dispatch({ type: "ruffle-ready" });
  } catch (e) {
    dispatch({ type: "load-failed", error: toMessage(e) });
  }
};

void start();

export {};