// The app's notices: unofficial, who owns what, and the version. The README says the same.

const OWNER = '© 2026 Ian Dela Cruz. All rights reserved.';

/** At the bottom of More, in both modes. */
export function Legal() {
  return (
    <section className="legal" data-testid="legal">
      <p className="sheet-hint">
        Unofficial fan companion, not affiliated with or endorsed by CMON, Gale Force Nine, or Herbert
        Properties LLC. You need your own copy of the board game.
      </p>
      <p className="sheet-hint">{OWNER} Version {__APP_VERSION__}</p>
      <details className="tip">
        <summary>Copyright, credits and privacy</summary>
        <p className="sheet-hint">
          The copyright covers this app's code, its own text and design, and its schematic map. You are free to
          play the app. Copying, changing, sharing or selling it needs written permission.
        </p>
        <p className="sheet-hint">
          Dune, Dune: War for Arrakis, and their characters, names, text and artwork belong to their respective
          owners. This app claims no rights to them.
        </p>
        <p className="sheet-hint">
          Built with React (MIT) and d3-delaunay (ISC). Fonts: Marcellus, Orbitron and Rajdhani (SIL Open Font
          License 1.1). Each keeps its own license.
        </p>
        <p className="sheet-hint">
          Privacy: the live app counts visits with Cloudflare Web Analytics, which uses no cookies. It sees the
          page, the site you came from, your country, browser and device type, and how fast the page loads. Your
          games and settings stay on this device.
        </p>
      </details>
    </section>
  );
}

/** One short line on the opening screen. */
export function LegalLine() {
  return (
    <p className="sheet-hint legal-line" data-testid="legal-line">
      Unofficial fan companion. You need the board game. {OWNER}
    </p>
  );
}
