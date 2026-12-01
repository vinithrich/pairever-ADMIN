/**
 * An app's name as a pill in that app's own brand colour.
 *
 * The colours are the same values the panel themes itself with
 * (--app-accent-end in styles/Customized Styles/_app-theme.scss). They are
 * repeated here rather than read from those CSS variables because this colours
 * a row by the app a USER or CALL belongs to, which is independent of the app
 * the admin is currently viewing the panel as — reading the live variable would
 * paint every badge the same colour.
 */
const APP_COLORS = {
  "0": "#aecc00", // PairEver
  "1": "#ff007b", // Flamez
  "2": "#007bff", // Bonding
  "3": "#9333ea", // HeyLove
  "4": "#ff5500", // Doly
  "5": "#0077b6", // Bestie
  "6": "#059669", // Lovetoday
  "7": "#4338ca", // NaughtyTalk
  "8": "#c2185b", // Flirt Fling
  "9": "#e11d48", // Lovust
  "10": "#4d7c0f", // Toxitalk
};

const AppBadge = ({ appName, label, muted = "—" }) => {
  // Nothing to show: a deleted caller whose app could not be recovered.
  if (!label && (appName === "" || appName === null || appName === undefined)) {
    return <span className="text-muted">{muted}</span>;
  }

  const color = APP_COLORS[String(appName)] || "#6c757d";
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
      {label || `App ${appName}`}
    </span>
  );
};

export default AppBadge;
