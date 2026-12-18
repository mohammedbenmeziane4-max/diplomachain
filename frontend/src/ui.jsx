// Petits composants d'interface réutilisables
const PATHS = {
  cap: "M2 9l10-5 10 5-10 5L2 9zm4 2.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5M22 9v6",
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  school: "M3 21h18M5 21V10m14 11V10M2 10l10-7 10 7H2zm7 11v-7m6 7v-7",
  search: "M11 19a8 8 0 100-16 8 8 0 000 16zm10 2l-4.3-4.3",
  history: "M3 12a9 9 0 109-9 9 9 0 00-7 3.3M3 3v4h4m5 0v5l3 2",
  wallet: "M3 7a2 2 0 012-2h13v4M3 7v11a2 2 0 002 2h15V9H5a2 2 0 01-2-2zm13 7h.01",
  upload: "M12 16V4m-5 5l5-5 5 5M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4",
  file: "M6 2h8l5 5v15H6V2zm8 0v5h5M9 13h7m-7 4h7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  cross: "M6 6l12 12M18 6L6 18",
  alert: "M12 3L2 21h20L12 3zm0 7v5m0 3h.01",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zm-3 9l2 2 4-4",
  trash: "M4 7h16M9 7V4h6v3m-9 0l1 14h10l1-14",
  ban: "M12 21a9 9 0 100-18 9 9 0 000 18zM5.6 5.6l12.8 12.8",
  users: "M9 11a4 4 0 100-8 4 4 0 000 8zm-7 10c0-4 3-6 7-6s7 2 7 6m0-18a4 4 0 010 8m2 4c2.5.8 4 3 4 6"
};

export function Icon({ name, size = 20 }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

// Zone de dépôt : le champ fichier transparent la recouvre entièrement,
// ce qui gère le clic, le glisser-déposer et la validation du formulaire
export function FileDrop({ label, file, onFile }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className={file ? "drop filled" : "drop"}>
        <Icon name={file ? "file" : "upload"} size={28} />
        <strong>{file ? file.name : "Glissez le PDF ici"}</strong>
        <small>
          {file
            ? `${Math.ceil(file.size / 1024)} Ko · cliquer pour changer`
            : "ou cliquez pour parcourir"}
        </small>
        <input
          type="file"
          accept=".pdf,application/pdf"
          onChange={(e) => onFile(e.target.files[0] ?? null)}
          required
        />
      </div>
    </label>
  );
}

export function PanelTitle({ icon, title, text, tone = "" }) {
  return (
    <header className="panel-title">
      <span className={`tile ${tone}`}>
        <Icon name={icon} />
      </span>
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
    </header>
  );
}

export function Status({ revoked }) {
  return (
    <span className={revoked ? "pill pill-warning" : "pill pill-success"}>
      <Icon name={revoked ? "alert" : "check"} size={14} />
      {revoked ? "Révoqué" : "Non révoqué"}
    </span>
  );
}

export function Address({ value }) {
  return (
    <code title={value}>
      {value.slice(0, 8)}…{value.slice(-6)}
    </code>
  );
}

export function Verdict({ tone, title, children }) {
  const icon = { success: "check", warning: "alert", invalid: "cross" }[tone];
  return (
    <div className={`result ${tone}`} role="status">
      <span className="result-icon">
        <Icon name={icon} size={30} />
      </span>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Details({ items }) {
  return (
    <dl className="details">
      {items.map(([term, value]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
