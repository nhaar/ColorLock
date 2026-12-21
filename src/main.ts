import { type Board, type Move, decodeBoard, encodeBoard, generateBoard, solveBoard  } from "./colorLock";

const SWF_URL = "./assets/colorLock.swf";
const RUFFLE_BASE = "./ruffle/";
/** SWF parameter carrying the starting board */
const BOARD_PARAM = "startBoard";
/** Page query parameter carrying the board */
const BOARD_QUERY_PARAM = "board";

// ---------- Ruffle types (minimal) ----------
type RufflePlayerElement = HTMLElement & {
  load(options: {
    url: string;
    parameters?: Record<string, string>;
    autoplay?: "auto" | "on" | "off";
    unmuteOverlay?: "visible" | "hidden";
    splashScreen?: boolean;
    allowScriptAccess?: boolean;
  }): Promise<void>;
};

type RuffleApi = {
  config?: Record<string, unknown>;
  newest?: () => { createPlayer(): RufflePlayerElement } | null;
};

declare global {
  interface Window {
    RufflePlayer?: RuffleApi;
    /** Called by the SWF
     * `start` is the ms epoch of when the game started
     * */
    onGameStart: (start: number) => void;
    /**
     * Called by the SWF
     * `move` move number played
     * `time` is the ms epoch of when the move was played
     * `solved` if the game ended
     * */
    onGameMove: (move: number, time: number, solved: boolean) => void;
  }
}

// ---------- State ----------

type Phase = "waiting" | "loading" | "playing" | "error";

type PlayerMove = Readonly<{ move: number; time: number }>;

type Game = Readonly<{
  startedAt: number;
  moves: readonly PlayerMove[];
  solved: boolean;
}>;

type Solutions = readonly (readonly Move[])[];

type State = Readonly<{
  phase: Phase;
  /** Games started, including restarts */
  started: number;
  /** Total time in ms of each finished game */
  completionTimes: readonly number[];
  /** Message shown when loading failed */
  error: string | null;
  /** Initial position of the current game */
  board: Board | null;
  game: Game | null;
  /** Solutions being displayed */
  solutions: Solutions | null;
}>;

type Action =
  | { type: "ruffle-ready" }
  | { type: "new-game"; board: Board }
  | { type: "game-loaded" }
  | { type: "load-failed"; error: string }
  | { type: "game-started"; start: number }
  | { type: "game-move"; move: number; time: number; solved: boolean }
  | { type: "show-solution" }
  | { type: "restart" }
  | { type: "reset" };

const initialState: State = {
  phase: "waiting",
  started: 0,
  completionTimes: [],
  error: null,
  board: null,
  game: null,
  solutions: null,
};

const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "ruffle-ready":
      return { ...state };
    case "new-game":
      return {
        ...state,
        phase: "loading",
        started: state.started + 1,
        error: null,
        board: action.board,
        game: null,
        solutions: null,
      };
    case "game-loaded":
      return { ...state, phase: "playing" };
    case "load-failed":
      return { ...state, phase: "error", error: action.error };
    case "game-started":
      if (state.phase === "waiting") return state;
      return { ...state, game: { startedAt: action.start, moves: [], solved: false } };
    case "game-move": {
      const { game } = state;
      // ignore moves with no active game, and lock the state once solved
      if (!game || game.solved) return state;
      return {
        ...state,
        game: {
          ...game,
          moves: [...game.moves, { move: action.move, time: action.time }],
          solved: action.solved,
        },
        completionTimes: action.solved
          ? [...state.completionTimes, action.time - game.startedAt]
          : state.completionTimes,
      };
    }
    case "show-solution":
      if (!state.board) return state;
      return { ...state, solutions: solveBoard(state.board) };
    case "restart":
      // nothing to restart until a game has been dealt
      if (!state.board) return state;
      // same board, but it counts as another game started
      return { ...state, phase: "loading", started: state.started + 1, error: null, game: null };
    case "reset":
      return { ...state, phase: "waiting", error: null, board: null, game: null, solutions: null };
  }
};

// ---------- pure API ----------

const phaseLabel: Readonly<Record<Phase, string>> = {
  waiting: "Waiting to start",
  loading: "Loading…",
  playing: "Playing",
  error: "Error",
};

const keyToAction = (e: KeyboardEvent, newBoard: () => Board): Action | null => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return null;
  switch (e.code) {
    case "Space":
      return { type: "new-game", board: newBoard() };
    case "KeyS":
      return { type: "show-solution" };
    case "KeyR":
      return { type: "restart" };
    case "Escape":
      return { type: "reset" };
    default:
      return null;
  }
};

type LoadableState = State & { board: Board };

/**
 * Whether an action needs the game (re)loaded, judged on the state after the action was applied
 * Narrows the state, so the board to load is known to exist
 */
const needsGameLoad = (action: Action, state: State): state is LoadableState => {
  switch (action.type) {
    case "new-game":
    case "restart":
      // a restart only reloads once a board has been dealt
      return state.board !== null;
    default:
      return false;
  }
};

/** A game is "live" once it has started and until it is solved */
const isLive = (game: Game | null): game is Game => game !== null && !game.solved;

const formatSeconds = (ms: number): string => `${(ms / 1000).toFixed(2)} s`;

type MoveTiming = Readonly<{
  move: number;
  /** ms since the previous move (or since game start for the first move) */
  duration: number;
}>;

type GameStats = Readonly<{
  totalTime: number;
  totalMoves: number;
  firstMoveTime: number;
  meanMoveTime: number;
  stdevMoveTime: number;
  timings: readonly MoveTiming[];
}>;

const computeStats = (game: Game): GameStats | null => {
  const { moves, startedAt } = game;
  const first = moves[0];
  const last = moves[moves.length - 1];
  if (!first || !last) return null;

  let prevTime = startedAt;
  const timings: MoveTiming[] = [];
  for (const m of moves) {
    timings.push({ move: m.move, duration: m.time - prevTime });
    prevTime = m.time;
  }

  const durations = timings.map((t) => t.duration);
  const mean = durations.reduce((a, b) => a + b, 0) / durations.length;
  const variance = durations.reduce((a, b) => a + (b - mean) ** 2, 0) / durations.length;

  return {
    totalTime: last.time - startedAt,
    totalMoves: moves.length,
    firstMoveTime: first.time - startedAt,
    meanMoveTime: mean,
    stdevMoveTime: Math.sqrt(variance),
    timings,
  };
};

type SessionStats = Readonly<{
  best: number;
  worst: number;
  mean: number;
  stdev: number;
}>;

const computeSessionStats = (times: readonly number[]): SessionStats | null => {
  if (times.length === 0) return null;
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  const variance = times.reduce((a, b) => a + (b - mean) ** 2, 0) / times.length;
  return {
    best: Math.min(...times),
    worst: Math.max(...times),
    mean,
    stdev: Math.sqrt(variance),
  };
};

// ---------- DOM (effects) ----------

const byId = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

const dom = {
  frame: byId<HTMLDivElement>("game-frame"),
  placeholder: byId<HTMLDivElement>("placeholder"),

  sessionLive: byId<HTMLElement>("session-live"),
  liveTimer: byId<HTMLElement>("live-timer"),
  games: byId<HTMLElement>("stat-games"),
  avgTime: byId<HTMLElement>("stat-avg-time"),
  bestTime: byId<HTMLElement>("stat-best-time"),
  worstTime: byId<HTMLElement>("stat-worst-time"),
  stdevTime: byId<HTMLElement>("stat-stdev-time"),

  gameStats: byId<HTMLElement>("game-stats"),
  totalTime: byId<HTMLElement>("game-total-time"),
  totalMoves: byId<HTMLElement>("game-total-moves"),
  firstMove: byId<HTMLElement>("game-first-move"),
  meanMove: byId<HTMLElement>("game-mean-move"),
  stdevMove: byId<HTMLElement>("game-stdev-move"),
  moveRows: byId<HTMLTableSectionElement>("game-move-rows"),

  answer: byId<HTMLElement>("answer"),
  answerCount: byId<HTMLElement>("answer-count"),
  answerMoves: byId<HTMLElement>("answer-moves"),
  answerList: byId<HTMLOListElement>("answer-list"),
};

const renderMoveRows = (stats: GameStats): void => {
  const rows = stats.timings.map(({ move, duration }) => {
    const tr = document.createElement("tr");
    for (const text of [String(move), formatSeconds(duration)]) {
      const td = document.createElement("td");
      td.textContent = text;
      tr.appendChild(td);
    }
    return tr;
  });
  dom.moveRows.replaceChildren(...rows);
};

const renderAnswer = (solutions: Solutions | null): void => {
  dom.answer.hidden = solutions === null;
  if (!solutions) return;

  dom.answerCount.textContent = String(solutions.length);
  // all have same length
  dom.answerMoves.textContent = solutions[0] ? String(solutions[0].length) : "";

  const items = solutions.map((solution) => {
    const li = document.createElement("li");
    li.textContent = solution.join(" ");
    return li;
  });
  dom.answerList.replaceChildren(...items);
};

const render = (state: State): void => {
  dom.frame.dataset.phase = state.phase;
  dom.placeholder.textContent =
    state.phase === "error" ? (state.error ?? phaseLabel.error) : phaseLabel[state.phase];

  // add timer once a game is live
  dom.sessionLive.hidden = !isLive(state.game);
  dom.games.textContent = `${state.completionTimes.length}/${state.started}`;

  const session = computeSessionStats(state.completionTimes);
  const fmt = (ms: number | undefined): string =>
    ms === undefined ? "---" : formatSeconds(ms);
  dom.avgTime.textContent = fmt(session?.mean);
  dom.bestTime.textContent = fmt(session?.best);
  dom.worstTime.textContent = fmt(session?.worst);
  dom.stdevTime.textContent = fmt(session?.stdev);

  // game stats are shown upon completing a game
  const stats = state.game?.solved ? computeStats(state.game) : null;
  dom.gameStats.hidden = stats === null;
  if (stats && state.game) {
    dom.totalTime.textContent = formatSeconds(stats.totalTime);
    dom.totalMoves.textContent = String(stats.totalMoves);
    dom.firstMove.textContent = formatSeconds(stats.firstMoveTime);
    dom.meanMove.textContent = formatSeconds(stats.meanMoveTime);
    dom.stdevMove.textContent = formatSeconds(stats.stdevMoveTime);
    renderMoveRows(stats);
  }

  renderAnswer(state.solutions);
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

const loadRuffleScript = async (): Promise<void> => {
  // Must be set before ruffle.js runs so it finds its .wasm chunks.
  window.RufflePlayer = { ...window.RufflePlayer, config: { publicPath: RUFFLE_BASE } };
  await loadScript(`${RUFFLE_BASE}ruffle.js`);
};

const createPlayer = (): RufflePlayerElement => {
  const player = window.RufflePlayer?.newest?.()?.createPlayer();
  if (!player) throw new Error("Ruffle failed to initialise");
  return player;
};

const toMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// ---------- URL (effects) ----------

/** Reads the board from the query string, or null if absent or invalid */
const readBoardFromUrl = (): Board | null => {
  const raw = new URLSearchParams(window.location.search).get(BOARD_QUERY_PARAM);
  if (!raw) return null;
  return decodeBoard(raw) ?? null;
};

/** Writes the board to the query string without adding a history entry */
const writeBoardToUrl = (board: Board): void => {
  const url = new URL(window.location.href);
  url.searchParams.set(BOARD_QUERY_PARAM, encodeBoard(board));
  window.history.replaceState(null, "", url);
};

// ---------- wiring ----------

const TIMER_INTERVAL_MS = 1000 / 60;

const start = async (): Promise<void> => {
  let state = initialState;
  let player: RufflePlayerElement | null = null;
  let timerId: number | null = null;
  /** Board from the URL when loaded, to skip generating first one */
  let pendingBoard: Board | null = readBoardFromUrl();
  /** Incremented on every load and reset, used to ignore superseded load callbacks that ran out of synch */
  let loadToken = 0;

  const loadGame = (p: RufflePlayerElement, board: Board): Promise<void> =>
    p.load({
      url: SWF_URL,
      parameters: { [BOARD_PARAM]: encodeBoard(board) },
      autoplay: "on",
      unmuteOverlay: "hidden",
      splashScreen: false,
      allowScriptAccess: true,
    });

  const tickTimer = (): void => {
    if (isLive(state.game)) {
      dom.liveTimer.textContent = formatSeconds(Date.now() - state.game.startedAt);
    }
  };

  const syncTimer = (): void => {
    if (isLive(state.game)) {
      tickTimer();
      if (timerId === null) timerId = window.setInterval(tickTimer, TIMER_INTERVAL_MS);
    } else if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  const dispatch = (action: Action): void => {
    state = reduce(state, action);
    render(state);
    syncTimer();

    if (action.type === "new-game") {
      if (action.board === pendingBoard) pendingBoard = null;
      writeBoardToUrl(action.board);
    }

    if (action.type === "reset" && player) {
      loadToken++; // invalidate any out of synch load
      player.remove();
      try {
        player = createPlayer();
        dom.frame.appendChild(player);
      } catch (e) {
        player = null;
        dispatch({ type: "load-failed", error: toMessage(e) });
      }
    }

    if (player && needsGameLoad(action, state)) {
      const token = ++loadToken;
      loadGame(player, state.board).then(
        () => {
          if (token === loadToken) dispatch({ type: "game-loaded" });
        },
        (e) => {
          if (token === loadToken) dispatch({ type: "load-failed", error: toMessage(e) });
        },
      );
    }
  };

  // Callbacks invoked by the SWF
  window.onGameStart = (startMs) => dispatch({ type: "game-started", start: startMs });
  window.onGameMove = (move, time, solved) => dispatch({ type: "game-move", move, time, solved });

  render(state);

  window.addEventListener("keydown", (e) => {
    const action = keyToAction(e, () => pendingBoard ?? generateBoard());
    if (!action) return;
    e.preventDefault();
    // Ignore game-affecting keys until Ruffle is ready.
    if (player) dispatch(action);
  });

  try {
    await loadRuffleScript();
    player = createPlayer();
    dom.frame.appendChild(player);
    dispatch({ type: "ruffle-ready" });
  } catch (e) {
    dispatch({ type: "load-failed", error: toMessage(e) });
  }
};

void start();

export {};