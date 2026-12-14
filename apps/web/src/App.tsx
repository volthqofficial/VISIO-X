import { mapLibreVersion } from "./map/maplibre.js";

export function App() {
  return (
    <main>
      <p>Wordmark placeholder</p>
      <h1>VISIO-X</h1>
      <p>UNDERSTAND THE WORLD</p>
      <p>Map engine {mapLibreVersion()}. GEO CORE proxy is /v1.</p>
    </main>
  );
}
