import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { createStore, type Action, type AppState, type AppStore } from "./model.js";

const StoreContext = createContext<AppStore | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const store = useMemo(() => createStore(), []);
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

function useAppStore(): AppStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("StoreProvider is missing");
  return store;
}

export function useAppState(): AppState {
  const store = useAppStore();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

export function useDispatch(): (action: Action) => void {
  return useAppStore().dispatch;
}
