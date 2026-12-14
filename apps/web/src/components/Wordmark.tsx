import { brand } from "@visiox/design-tokens";

export function Wordmark() {
  return (
    <div className="wordmark">
      <p className="wordmark-label">{brand.wordmarkLabel}</p>
      <p className="wordmark-text">{brand.wordmark}</p>
      <p className="slogan">{brand.slogan}</p>
    </div>
  );
}
