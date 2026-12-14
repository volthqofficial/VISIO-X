import { MapScreen } from "./components/MapScreen.js";
import { StoreProvider } from "./state/store.js";

export function App() {
  return (
    <StoreProvider>
      <MapScreen />
    </StoreProvider>
  );
}
