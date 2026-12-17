export default function Footer({ mode }) {
  return <footer className="app-footer"><span>FogWatch <i>·</i> Drive smarter. Drive safer.</span><span>{mode === 'demo' ? 'Saved demonstration data' : 'Estimates use forecast data, not road sensors.'} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></span></footer>
}
