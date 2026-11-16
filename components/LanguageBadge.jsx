/**
 * A user's or staff member's language as a coloured pill.
 *
 * Built to match AppBadge exactly — soft tinted background, matching border,
 * coloured text — so a row carrying both badges reads as one system rather than
 * two unrelated styles.
 *
 * The six high-volume languages get hues spread as far apart as possible
 * (rose / sky / amber / violet / teal / lime), because those are the ones an
 * admin scans past hundreds of times and has to tell apart at a glance. Live
 * counts they were chosen against: Tamil 226,972 · English 43,334 ·
 * Hindi 33,650 · Kannada 28,452 · Malayalam 25,258 · Telugu 8,535.
 */
const LANGUAGE_COLORS = {
  tamil: "#e11d48",
  english: "#0ea5e9",
  hindi: "#f59e0b",
  kannada: "#8b5cf6",
  malayalam: "#14b8a6",
  telugu: "#84cc16",
  // Long tail — a few dozen users each, so they only need to be distinct from
  // the six above, not from each other at speed.
  bengali: "#06b6d4",
  marathi: "#d946ef",
  gujarati: "#f97316",
  punjabi: "#0369a1",
};

// A language nobody registered above still gets a stable colour of its own
// rather than joining everything else in grey: the same name always picks the
// same entry, so a new language added to the app is readable here immediately.
const FALLBACK_COLORS = ["#7c3aed", "#059669", "#ca8a04", "#be123c", "#0891b2"];

const fallbackColor = (key) => {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
};

const LanguageBadge = ({ language, muted = "—" }) => {
  // 75,405 users have never picked one. That is a real state, not missing data,
  // so it reads as a dash rather than an invented default.
  const name = String(language || "").trim();
  if (!name) return <span className="text-muted">{muted}</span>;

  const key = name.toLowerCase();
  const color = LANGUAGE_COLORS[key] || fallbackColor(key);

  return (
    <span
      className="badge rounded-pill"
      style={{
        backgroundColor: `${color}26`,
        color,
        border: `1px solid ${color}66`,
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      {name}
    </span>
  );
};

export default LanguageBadge;
