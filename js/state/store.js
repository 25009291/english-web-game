import { persistSaveData } from './storage.js';

export function createStore(initialSave) {
  let state = {
    save: initialSave,
    route: {
      tab: 'explore',
      cityId: 'singapore',
      stageId: null
    },
    manifest: null,
    cosmetics: null,
    citiesById: {},
    activeStageSession: null
  };

  const listeners = new Set();

  function notify() {
    for (const listener of listeners) {
      listener(state);
    }
  }

  function getState() {
    return state;
  }

  function setState(updater) {
    const patch = typeof updater === 'function' ? updater(state) : updater;
    if (!patch || typeof patch !== 'object') return state;
    state = { ...state, ...patch };
    notify();
    return state;
  }

  function updateSave(mutatorFn) {
    const cloned = JSON.parse(JSON.stringify(state.save));
    const result = mutatorFn(cloned);
    const nextSave = result !== undefined ? result : cloned;
    persistSaveData(nextSave);
    state = { ...state, save: nextSave };
    notify();
    return nextSave;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    getState,
    setState,
    updateSave,
    subscribe
  };
}
