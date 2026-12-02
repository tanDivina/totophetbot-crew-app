// Page styles, injected once by App.tsx. Colors come from the palettes below, picked by the host theme mode
// (data-mode), so status colors keep their contrast in light and dark without depending on host tokens.
// Neutral surfaces use translucent grey so they sit on whatever background the host paints.
//
// Contrast: text on its own badge or tile background is at least 7:1 in the light palette and above 7:1
// in the dark one; muted text is at least 5:1 on the page and on conflict rows.
// Status is never color alone: every badge also has an icon shape and a text label.

export const STYLES = `
.tb-root {
  --tb-border: rgba(120, 128, 140, 0.32);
  --tb-border-strong: rgba(120, 128, 140, 0.55);
  --tb-surface: rgba(120, 128, 140, 0.08);
  --tb-hover: rgba(120, 128, 140, 0.16);
  --tb-track: rgba(120, 128, 140, 0.22);
  --tb-muted: #55606e;
  --tb-accent: #1d57c7;
  --tb-on-accent: #ffffff;

  --tb-confirmed-bg: #e1f3e7;  --tb-confirmed-fg: #11502a;  --tb-confirmed-line: #9bd3ae;  --tb-confirmed-bar: #2e9d58;
  --tb-proposed-bg:  #fff1cf;  --tb-proposed-fg:  #664000;  --tb-proposed-line:  #e3c068;  --tb-proposed-bar:  #d99a0b;
  --tb-conflict-bg:  #fde3e3;  --tb-conflict-fg:  #7a1a1a;  --tb-conflict-line:  #ec9d9d;  --tb-conflict-bar:  #d64545;
  --tb-skipped-bg:   #e6e9ef;  --tb-skipped-fg:   #384252;  --tb-skipped-line:   #b4bcc9;  --tb-skipped-bar:   #7c8798;
  --tb-empty-bg:     transparent; --tb-empty-fg:  #4a5565;  --tb-empty-line:     #aab3c0;  --tb-empty-bar:     transparent;
  --tb-action-bg:    #dfe9fd;  --tb-action-fg:    #12388a;  --tb-action-line:    #9db8ee;
  --tb-neutral-bg:   #e6e9ef;  --tb-neutral-fg:   #384252;  --tb-neutral-line:   #b4bcc9;

  color: inherit;
  font-size: 14px;
  line-height: 1.5;
  max-width: 1280px;
}
.tb-root[data-mode="dark"] {
  --tb-border: rgba(160, 170, 185, 0.28);
  --tb-border-strong: rgba(160, 170, 185, 0.5);
  --tb-surface: rgba(160, 170, 185, 0.08);
  --tb-hover: rgba(160, 170, 185, 0.16);
  --tb-track: rgba(160, 170, 185, 0.2);
  --tb-muted: #a5afbd;
  --tb-accent: #7aa9ff;
  --tb-on-accent: #0a1428;

  --tb-confirmed-bg: rgba(52, 211, 153, 0.15);  --tb-confirmed-fg: #86e8b9;  --tb-confirmed-line: rgba(52, 211, 153, 0.45);  --tb-confirmed-bar: #3ccf8e;
  --tb-proposed-bg:  rgba(251, 191, 36, 0.15);  --tb-proposed-fg:  #f7d37a;  --tb-proposed-line:  rgba(251, 191, 36, 0.45);  --tb-proposed-bar:  #f0b429;
  --tb-conflict-bg:  rgba(248, 113, 113, 0.17); --tb-conflict-fg:  #fdb0b0;  --tb-conflict-line:  rgba(248, 113, 113, 0.5);   --tb-conflict-bar:  #f26b6b;
  --tb-skipped-bg:   rgba(148, 163, 184, 0.17); --tb-skipped-fg:   #cfd8e4;  --tb-skipped-line:   rgba(148, 163, 184, 0.45);  --tb-skipped-bar:   #8e9bb0;
  --tb-empty-bg:     transparent; --tb-empty-fg:  #a5afbd;  --tb-empty-line:     rgba(148, 163, 184, 0.5);  --tb-empty-bar:     transparent;
  --tb-action-bg:    rgba(122, 169, 255, 0.17); --tb-action-fg:    #b4cdff;  --tb-action-line:    rgba(122, 169, 255, 0.5);
  --tb-neutral-bg:   rgba(148, 163, 184, 0.17); --tb-neutral-fg:   #cfd8e4;  --tb-neutral-line:   rgba(148, 163, 184, 0.45);
}

.tb-root *, .tb-root *::before, .tb-root *::after { box-sizing: border-box; }
.tb-root button { font: inherit; color: inherit; }
.tb-root :focus-visible { outline: 2px solid var(--tb-accent); outline-offset: 2px; }
.tb-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.tb-muted { color: var(--tb-muted); }
.tb-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; }

/* layout */
.tb-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.tb-layout { display: grid; grid-template-columns: minmax(260px, 340px) minmax(0, 1fr); gap: 20px; align-items: start; }
.tb-col { min-width: 0; display: flex; flex-direction: column; gap: 14px; }
.tb-btn.tb-back { display: none; align-self: flex-start; }
@media (max-width: 920px) {
  .tb-layout { grid-template-columns: minmax(0, 1fr); }
  .tb-layout[data-selected="true"] .tb-list-col { display: none; }
  .tb-layout[data-selected="false"] .tb-detail-col { display: none; }
  .tb-btn.tb-back { display: inline-flex; }
}

/* buttons */
.tb-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 7px 14px; border-radius: 8px; border: 1px solid var(--tb-border-strong);
  background: transparent; cursor: pointer; font-weight: 500; min-height: 34px;
}
.tb-btn:hover:not(:disabled) { background: var(--tb-hover); }
.tb-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.tb-btn-primary { background: var(--tb-accent); border-color: var(--tb-accent); color: var(--tb-on-accent); font-weight: 600; }
.tb-btn-primary:hover:not(:disabled) { background: var(--tb-accent); filter: brightness(1.08); }
.tb-btn-large { padding: 10px 20px; min-height: 42px; font-size: 15px; }

/* badges */
.tb-badge {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px 2px 7px; border-radius: 999px;
  border: 1px solid var(--tb-neutral-line); background: var(--tb-neutral-bg); color: var(--tb-neutral-fg);
  font-size: 12px; font-weight: 600; line-height: 1.5; white-space: nowrap;
}
.tb-badge[data-kind="confirmed"] { background: var(--tb-confirmed-bg); color: var(--tb-confirmed-fg); border-color: var(--tb-confirmed-line); }
.tb-badge[data-kind="proposed"]  { background: var(--tb-proposed-bg);  color: var(--tb-proposed-fg);  border-color: var(--tb-proposed-line); }
.tb-badge[data-kind="conflict"]  { background: var(--tb-conflict-bg);  color: var(--tb-conflict-fg);  border-color: var(--tb-conflict-line); }
.tb-badge[data-kind="skipped"]   { background: var(--tb-skipped-bg);   color: var(--tb-skipped-fg);   border-color: var(--tb-skipped-line); }
.tb-badge[data-kind="empty"]     { background: var(--tb-empty-bg);     color: var(--tb-empty-fg);     border-color: var(--tb-empty-line); border-style: dashed; }
.tb-badge[data-kind="action"]    { background: var(--tb-action-bg);    color: var(--tb-action-fg);    border-color: var(--tb-action-line); }
.tb-badge[data-kind="neutral"]   { background: var(--tb-neutral-bg);   color: var(--tb-neutral-fg);   border-color: var(--tb-neutral-line); }

/* progress bar */
.tb-bar { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: var(--tb-track); gap: 2px; }
.tb-bar > span { display: block; height: 100%; min-width: 3px; }
.tb-bar > span[data-kind="confirmed"] { background: var(--tb-confirmed-bar); }
.tb-bar > span[data-kind="proposed"]  { background: var(--tb-proposed-bar); }
.tb-bar > span[data-kind="conflict"]  { background: var(--tb-conflict-bar); }
.tb-bar > span[data-kind="skipped"]   { background: var(--tb-skipped-bar); }

/* session list */
.tb-list { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0; list-style: none; }
.tb-session {
  display: flex; flex-direction: column; gap: 8px; width: 100%; text-align: left; cursor: pointer;
  padding: 12px 14px; border-radius: 10px; border: 1px solid var(--tb-border); background: var(--tb-surface);
}
.tb-session:hover { background: var(--tb-hover); }
.tb-session[aria-current="true"] { border-color: var(--tb-accent); box-shadow: 0 0 0 1px var(--tb-accent); }
.tb-session-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.tb-session-title { font-weight: 600; overflow-wrap: anywhere; }
.tb-session-meta { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 12.5px; color: var(--tb-muted); }

/* detail header and counts */
.tb-detail-head { display: flex; flex-direction: column; gap: 6px; }
.tb-detail-title { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0; font-size: 20px; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
.tb-counts { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 10px; }
.tb-count { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--tb-border); background: var(--tb-surface); }
.tb-count-num { font-size: 22px; font-weight: 700; line-height: 1.1; }
.tb-count[data-kind="confirmed"] { background: var(--tb-confirmed-bg); border-color: var(--tb-confirmed-line); color: var(--tb-confirmed-fg); }
.tb-count[data-kind="proposed"]  { background: var(--tb-proposed-bg);  border-color: var(--tb-proposed-line);  color: var(--tb-proposed-fg); }
.tb-count[data-kind="conflict"]  { background: var(--tb-conflict-bg);  border-color: var(--tb-conflict-line);  color: var(--tb-conflict-fg); }
.tb-count[data-kind="skipped"]   { background: var(--tb-skipped-bg);   border-color: var(--tb-skipped-line);   color: var(--tb-skipped-fg); }
.tb-count[data-kind="empty"]     { background: var(--tb-empty-bg);     border-color: var(--tb-empty-line);     color: var(--tb-empty-fg); border-style: dashed; }
.tb-count[data-zero="true"] { opacity: 0.7; }

/* banners */
.tb-banner { display: flex; gap: 10px; align-items: flex-start; padding: 10px 14px; border-radius: 10px; border: 1px solid var(--tb-neutral-line); background: var(--tb-neutral-bg); color: var(--tb-neutral-fg); }
.tb-banner[data-kind="error"]   { background: var(--tb-conflict-bg);  color: var(--tb-conflict-fg);  border-color: var(--tb-conflict-line); }
.tb-banner[data-kind="success"] { background: var(--tb-confirmed-bg);  color: var(--tb-confirmed-fg);  border-color: var(--tb-confirmed-line); }
.tb-banner[data-kind="action"]  { background: var(--tb-action-bg);     color: var(--tb-action-fg);     border-color: var(--tb-action-line); }
.tb-banner-body { flex: 1; min-width: 0; }
.tb-banner-body p { margin: 0; }
.tb-banner svg { flex: none; margin-top: 3px; }
.tb-banner-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }

/* conflicts */
.tb-conflicts { display: flex; flex-direction: column; gap: 12px; }
.tb-conflict { border: 1px solid var(--tb-conflict-line); background: var(--tb-conflict-bg); color: var(--tb-conflict-fg); border-radius: 10px; padding: 12px 14px; }
.tb-conflict h4 { margin: 0 0 8px; font-size: 14px; font-weight: 700; }
.tb-versions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
@media (max-width: 640px) { .tb-versions { grid-template-columns: minmax(0, 1fr); } }
.tb-version { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--tb-conflict-line); }
.tb-version-label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
.tb-version-value { margin-top: 2px; overflow-wrap: anywhere; font-weight: 600; }
.tb-version-quote { margin-top: 4px; font-size: 12.5px; font-style: italic; overflow-wrap: anywhere; }

/* summary and approval */
.tb-summary { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; }
.tb-summary li { display: grid; grid-template-columns: minmax(120px, 0.4fr) minmax(0, 1fr); gap: 4px 16px; padding: 8px 0; border-bottom: 1px solid var(--tb-border); }
.tb-summary li:last-child { border-bottom: 0; }
@media (max-width: 640px) { .tb-summary li { grid-template-columns: minmax(0, 1fr); } }
.tb-summary-label { color: var(--tb-muted); }
.tb-summary-value { overflow-wrap: anywhere; font-weight: 500; }
.tb-hash { display: flex; flex-direction: column; gap: 4px; margin-top: 14px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--tb-border); background: var(--tb-surface); }
.tb-hash code { overflow-wrap: anywhere; }
.tb-approve-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 14px; }
.tb-export-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }

/* field table */
.tb-filter { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 10px; }
.tb-filter input { width: 16px; height: 16px; accent-color: var(--tb-accent); }
.tb-table-wrap { overflow-x: auto; }
.tb-table { width: 100%; border-collapse: collapse; min-width: 560px; }
.tb-table th { text-align: left; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--tb-muted); padding: 6px 10px; border-bottom: 1px solid var(--tb-border-strong); }
.tb-table td { vertical-align: top; padding: 9px 10px; border-bottom: 1px solid var(--tb-border); overflow-wrap: anywhere; }
.tb-table th.tb-section { font-size: 13px; text-transform: none; letter-spacing: 0; color: inherit; padding-top: 16px; border-bottom: 1px solid var(--tb-border-strong); }
.tb-table tr[data-status="conflict"] td { background: var(--tb-conflict-bg); color: var(--tb-conflict-fg); }
.tb-table tr[data-status="conflict"] .tb-muted { color: inherit; }
.tb-field-title { font-weight: 600; }
.tb-field-path { font-size: 12px; color: var(--tb-muted); }
.tb-quote { margin: 0; padding-left: 10px; border-left: 2px solid var(--tb-border-strong); font-style: italic; color: var(--tb-muted); }
.tb-table tr[data-status="conflict"] .tb-quote { color: inherit; }

/* empty and loading */
.tb-empty { padding: 28px 18px; text-align: center; border: 1px dashed var(--tb-border-strong); border-radius: 12px; }
.tb-empty h3 { margin: 0 0 6px; font-size: 16px; }
.tb-empty p { margin: 0 auto; max-width: 52ch; color: var(--tb-muted); }
.tb-empty ul { margin: 12px auto 0; padding: 0; list-style: none; display: inline-flex; flex-direction: column; gap: 4px; text-align: left; }
.tb-section-title { margin: 0 0 10px; font-size: 15px; font-weight: 700; }
.tb-note { margin: 0; color: var(--tb-muted); }
`
