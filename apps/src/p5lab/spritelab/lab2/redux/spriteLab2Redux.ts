import {PayloadAction, createSlice} from '@reduxjs/toolkit';

// The full set of tabs for the SpriteLab2 full-screen UI.
// In display order: the scene-editing tabs (grouped behind the scene
// picker), then Images, then Play.
export const ALL_TABS = ['World', 'Code', 'Images', 'Play'] as const;
export type Tab = (typeof ALL_TABS)[number];

// Redux mirror of the scenes (full data lives in project sources), so the
// scene selector and the go-to-scene dropdown can read it reactively.
export interface SceneMetadata {
  id: string;
  name: string;
  /** A picture of the scene, when it has one (sceneThumbnails.ts). */
  thumbnail?: string;
}

// One of the user's Music Lab projects; channel is the value a play music
// block stores.
export interface MusicProjectOption {
  channel: string;
  name: string;
  updatedAt?: string;
}

export interface ActivePrompt {
  promptText: string;
  variableName: string;
  choices?: string[];
}

export type AskAiStatus =
  | {state: 'pending'}
  | {state: 'failed'; message: string};

export interface SpriteLab2State {
  activeTab: Tab;
  hasRun: boolean;
  scenes: SceneMetadata[];
  musicProjects: MusicProjectOption[];
  /** When musicProjects was fetched (ms since the epoch); 0 before that. */
  musicProjectsFetchedAt: number;
  /** The play music block whose song picker is open. */
  musicPickerBlockId: string | null;
  prompt: ActivePrompt | null;
  askAi: AskAiStatus | null;
}

const initialState: SpriteLab2State = {
  activeTab: 'Code',
  hasRun: false,
  scenes: [],
  musicProjects: [],
  musicProjectsFetchedAt: 0,
  musicPickerBlockId: null,
  prompt: null,
  askAi: null,
};

const spriteLab2Slice = createSlice({
  name: 'spriteLab2',
  initialState,
  reducers: {
    setActiveTab: (state, action: PayloadAction<Tab>) => {
      state.activeTab = action.payload;
    },
    setHasRun: (state, action: PayloadAction<boolean>) => {
      state.hasRun = action.payload;
    },
    setScenes: (state, action: PayloadAction<SceneMetadata[]>) => {
      state.scenes = action.payload;
    },
    setMusicProjects: {
      reducer: (
        state,
        action: PayloadAction<{projects: MusicProjectOption[]; at: number}>
      ) => {
        state.musicProjects = action.payload.projects;
        state.musicProjectsFetchedAt = action.payload.at;
      },
      prepare: (projects: MusicProjectOption[]) => ({
        payload: {projects, at: Date.now()},
      }),
    },
    addMusicProject: (state, action: PayloadAction<MusicProjectOption>) => {
      state.musicProjects.unshift(action.payload);
    },
    openMusicPicker: (state, action: PayloadAction<string>) => {
      state.musicPickerBlockId = action.payload;
    },
    closeMusicPicker: state => {
      state.musicPickerBlockId = null;
    },
    showPrompt: (state, action: PayloadAction<ActivePrompt>) => {
      state.prompt = action.payload;
    },
    clearPrompt: state => {
      state.prompt = null;
    },
    askAiPending: state => {
      state.askAi = {state: 'pending'};
    },
    askAiFailed: (state, action: PayloadAction<string>) => {
      state.askAi = {state: 'failed', message: action.payload};
    },
    // An answer takes down the spinner, but not a failure message,
    // as the failure message could be from another request.
    askAiAnswered: state => {
      if (state.askAi?.state === 'pending') {
        state.askAi = null;
      }
    },
    clearAskAi: state => {
      state.askAi = null;
    },
    resetSpriteLab2: () => initialState,
  },
});

export const {
  setActiveTab,
  setHasRun,
  setScenes,
  setMusicProjects,
  addMusicProject,
  openMusicPicker,
  closeMusicPicker,
  showPrompt,
  clearPrompt,
  askAiPending,
  askAiFailed,
  askAiAnswered,
  clearAskAi,
  resetSpriteLab2,
} = spriteLab2Slice.actions;

export default spriteLab2Slice.reducer;
