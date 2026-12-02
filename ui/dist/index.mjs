import { jsx as t, jsxs as r, Fragment as v } from "react/jsx-runtime";
import { useState as m, useId as me, useMemo as _, useRef as x, useEffect as E, useCallback as M } from "react";
import { useAppApi as fe, useAppInfo as ge, useNotify as ve, useTheme as ye } from "@kirocrew/app-sdk";
import { Card as ee, CardTitle as te, PageHeader as xe } from "@kirocrew/app-sdk/ui";
const we = /^[a-z0-9-]{8,64}$/;
function ke(e) {
  return typeof e == "string" && we.test(e);
}
const $ = ["confirmed", "proposed", "conflict", "skipped", "empty"], P = {
  confirmed: "Confirmed",
  proposed: "Proposed",
  conflict: "Conflict",
  skipped: "Skipped",
  empty: "Empty"
}, Ne = {
  confirmed: "You stated this yourself.",
  proposed: "The interviewer has a value but you have not confirmed it yet.",
  conflict: "Two different answers were given. Say in chat which one is right.",
  skipped: "You chose not to answer this.",
  empty: "Not answered yet."
};
function ne(e) {
  return e === "approval" ? "approval" : e === "approved" ? "approved" : "collecting";
}
function Se(e) {
  return $.reduce((n, a) => n + (e[a] ?? 0), 0);
}
function A(e) {
  if (e == null) return "";
  let n;
  return typeof e == "string" ? n = e : typeof e == "boolean" ? n = e ? "Yes" : "No" : typeof e == "number" || typeof e == "bigint" ? n = String(e) : Array.isArray(e) && e.every((a) => a === null || typeof a != "object") ? n = e.map((a) => A(a)).join(", ") : n = JSON.stringify(e), n.length > 2e3 ? `${n.slice(0, 2e3)}...` : n;
}
function U(e) {
  var n;
  if (e !== null && typeof e == "object" && !Array.isArray(e) && "value" in e) {
    const a = e, i = typeof a.quote == "string" ? a.quote : typeof ((n = a.source) == null ? void 0 : n.quote) == "string" ? a.source.quote : void 0;
    return { value: a.value, quote: i };
  }
  return { value: e };
}
const B = "en";
function R(e) {
  const n = new Date(e);
  return Number.isNaN(n.getTime()) ? "" : new Intl.DateTimeFormat(B, { dateStyle: "medium", timeStyle: "short" }).format(n);
}
function re(e, n = Date.now()) {
  const a = new Date(e);
  if (Number.isNaN(a.getTime())) return "";
  const i = Math.round((a.getTime() - n) / 1e3), o = Math.abs(i), s = new Intl.RelativeTimeFormat(B, { numeric: "auto" });
  return o < 45 ? s.format(0, "second") : o < 45 * 60 ? s.format(Math.round(i / 60), "minute") : o < 22 * 3600 ? s.format(Math.round(i / 3600), "hour") : o < 6 * 86400 ? s.format(Math.round(i / 86400), "day") : R(e);
}
const Ae = { en: "English", es: "Spanish" };
function F(e) {
  const n = e.trim(), a = Ae[n.toLowerCase()];
  if (a) return a;
  try {
    return new Intl.DisplayNames(B, { type: "language" }).of(n) ?? n.toUpperCase();
  } catch {
    return n.toUpperCase();
  }
}
function Te(e) {
  return e.replace(/(.{8})/g, "$1 ").trim();
}
function Ee(e, n, a) {
  return `${e} ${e === 1 ? n : a}`;
}
function ae(e) {
  const n = $.filter((a) => (e[a] ?? 0) > 0).map((a) => `${e[a]} ${P[a].toLowerCase()}`);
  return n.length > 0 ? n.join(", ") : "No fields";
}
function Ie(e, n) {
  const a = e.replace(/[^A-Za-z0-9._-]/g, "_").replace(/^\.+/, "");
  return a.length > 0 ? a.slice(0, 120) : n;
}
function Ce(e, n, a) {
  const i = URL.createObjectURL(new Blob([n], { type: `${a};charset=utf-8` })), o = document.createElement("a");
  o.href = i, o.download = e, o.rel = "noopener", document.body.appendChild(o), o.click(), o.remove(), setTimeout(() => URL.revokeObjectURL(i), 1e4);
}
const Le = {
  check: /* @__PURE__ */ t("path", { d: "M3.5 8.5l3 3 6-7" }),
  clock: /* @__PURE__ */ r(v, { children: [
    /* @__PURE__ */ t("circle", { cx: "8", cy: "8", r: "6" }),
    /* @__PURE__ */ t("path", { d: "M8 4.6V8l2.4 1.5" })
  ] }),
  alert: /* @__PURE__ */ r(v, { children: [
    /* @__PURE__ */ t("path", { d: "M8 2.2l6.2 11.1H1.8L8 2.2z" }),
    /* @__PURE__ */ t("path", { d: "M8 6.6v3" }),
    /* @__PURE__ */ t("path", { d: "M8 11.5v.1" })
  ] }),
  minus: /* @__PURE__ */ r(v, { children: [
    /* @__PURE__ */ t("circle", { cx: "8", cy: "8", r: "6" }),
    /* @__PURE__ */ t("path", { d: "M5.2 8h5.6" })
  ] }),
  circle: /* @__PURE__ */ t("circle", { cx: "8", cy: "8", r: "5.5", strokeDasharray: "2 2.2" }),
  info: /* @__PURE__ */ r(v, { children: [
    /* @__PURE__ */ t("circle", { cx: "8", cy: "8", r: "6" }),
    /* @__PURE__ */ t("path", { d: "M8 7.4V11" }),
    /* @__PURE__ */ t("path", { d: "M8 5v.1" })
  ] }),
  back: /* @__PURE__ */ t("path", { d: "M13 8H3.2M7 4L3 8l4 4" }),
  download: /* @__PURE__ */ t("path", { d: "M8 2.5v8M4.6 7.4L8 10.8l3.4-3.4M3 13.5h10" }),
  refresh: /* @__PURE__ */ t("path", { d: "M13 8a5 5 0 1 1-1.7-3.8M13 2.6v3h-3" }),
  shield: /* @__PURE__ */ r(v, { children: [
    /* @__PURE__ */ t("path", { d: "M8 1.8l5 1.8v4.2c0 3-2.2 5-5 6.4-2.8-1.4-5-3.4-5-6.4V3.6L8 1.8z" }),
    /* @__PURE__ */ t("path", { d: "M5.7 8l1.7 1.7 3-3.4" })
  ] })
};
function d({ name: e, size: n = 16 }) {
  return /* @__PURE__ */ t(
    "svg",
    {
      width: n,
      height: n,
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.5",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      focusable: "false",
      children: Le[e]
    }
  );
}
const Me = {
  confirmed: "check",
  proposed: "clock",
  conflict: "alert",
  skipped: "minus",
  empty: "circle"
};
function ze({ status: e }) {
  return /* @__PURE__ */ r("span", { className: "tb-badge", "data-kind": e, title: Ne[e], children: [
    /* @__PURE__ */ t(d, { name: Me[e], size: 13 }),
    P[e]
  ] });
}
function oe({ step: e }) {
  return e === "approval" ? /* @__PURE__ */ r("span", { className: "tb-badge", "data-kind": "action", children: [
    /* @__PURE__ */ t(d, { name: "shield", size: 13 }),
    "Needs your approval"
  ] }) : e === "approved" ? /* @__PURE__ */ r("span", { className: "tb-badge", "data-kind": "confirmed", children: [
    /* @__PURE__ */ t(d, { name: "check", size: 13 }),
    "Approved"
  ] }) : /* @__PURE__ */ r("span", { className: "tb-badge", "data-kind": "neutral", children: [
    /* @__PURE__ */ t(d, { name: "clock", size: 13 }),
    "In progress"
  ] });
}
function ie({ counts: e }) {
  const n = Se(e), a = ae(e);
  return /* @__PURE__ */ t("div", { className: "tb-bar", role: "img", "aria-label": a, title: a, children: n > 0 && $.filter((i) => e[i] > 0).map((i) => /* @__PURE__ */ t("span", { "data-kind": i, style: { flexGrow: e[i], flexBasis: 0 } }, i)) });
}
function Z({ label: e, side: n }) {
  const { value: a, quote: i } = U(n);
  return /* @__PURE__ */ r("div", { className: "tb-version", children: [
    /* @__PURE__ */ t("div", { className: "tb-version-label", children: e }),
    /* @__PURE__ */ t("div", { className: "tb-version-value", children: A(a) || "No value" }),
    i ? /* @__PURE__ */ t("div", { className: "tb-version-quote", children: `“${i}”` }) : null
  ] });
}
function $e({ fields: e }) {
  return e.length === 0 ? null : /* @__PURE__ */ r("section", { className: "tb-conflicts", "aria-label": "Open conflicts", children: [
    /* @__PURE__ */ r("div", { className: "tb-banner", "data-kind": "error", role: "status", children: [
      /* @__PURE__ */ t(d, { name: "alert" }),
      /* @__PURE__ */ t("div", { className: "tb-banner-body", children: /* @__PURE__ */ r("p", { children: [
        /* @__PURE__ */ r("strong", { children: [
          e.length === 1 ? "One answer conflicts" : `${e.length} answers conflict`,
          "."
        ] }),
        " Tell the interviewer in chat which one is right. It will not choose for you."
      ] }) })
    ] }),
    e.map((n) => {
      var a, i;
      return /* @__PURE__ */ r("div", { className: "tb-conflict", children: [
        /* @__PURE__ */ t("h4", { children: n.title || n.path }),
        /* @__PURE__ */ r("div", { className: "tb-versions", children: [
          /* @__PURE__ */ t(Z, { label: "Earlier answer (kept)", side: (a = n.conflict) == null ? void 0 : a.kept }),
          /* @__PURE__ */ t(Z, { label: "New answer", side: (i = n.conflict) == null ? void 0 : i.incoming })
        ] })
      ] }, n.path);
    })
  ] });
}
function Re(e) {
  var a;
  const n = /* @__PURE__ */ new Map();
  for (const i of e) {
    const o = ((a = i.section) == null ? void 0 : a.trim()) || "Other", s = n.get(o);
    s ? s.push(i) : n.set(o, [i]);
  }
  return [...n].map(([i, o]) => ({ section: i, fields: o }));
}
function Q(e) {
  return e.status === "proposed" || e.status === "conflict";
}
function je({ field: e }) {
  var a, i;
  if (e.status === "conflict") {
    const o = A(U((a = e.conflict) == null ? void 0 : a.kept).value), s = A(U((i = e.conflict) == null ? void 0 : i.incoming).value);
    return /* @__PURE__ */ r(v, { children: [
      /* @__PURE__ */ r("div", { children: [
        /* @__PURE__ */ t("span", { className: "tb-muted", children: "Kept: " }),
        o || "No value"
      ] }),
      /* @__PURE__ */ r("div", { children: [
        /* @__PURE__ */ t("span", { className: "tb-muted", children: "New: " }),
        s || "No value"
      ] })
    ] });
  }
  const n = A(e.value);
  return e.status === "skipped" ? /* @__PURE__ */ t("span", { className: "tb-muted", children: "Skipped on purpose" }) : n ? /* @__PURE__ */ r(v, { children: [
    /* @__PURE__ */ t("div", { children: n }),
    e.assumption ? /* @__PURE__ */ r("div", { className: "tb-field-path", children: [
      "Assumed: ",
      e.assumption
    ] }) : null,
    e.invalid ? /* @__PURE__ */ t("div", { className: "tb-field-path", children: "This answer does not fit the rules of the form yet." }) : null
  ] }) : /* @__PURE__ */ t("span", { className: "tb-muted", children: "No answer yet" });
}
function qe({ fields: e }) {
  const [n, a] = m(!1), i = me(), o = _(() => e.filter(Q).length, [e]), s = _(
    () => Re(n ? e.filter(Q) : e),
    [e, n]
  );
  return e.length === 0 ? /* @__PURE__ */ t("p", { className: "tb-note", children: "No fields yet." }) : /* @__PURE__ */ r("div", { children: [
    /* @__PURE__ */ r("label", { className: "tb-filter", htmlFor: i, children: [
      /* @__PURE__ */ t(
        "input",
        {
          id: i,
          type: "checkbox",
          checked: n,
          onChange: (b) => a(b.target.checked)
        }
      ),
      /* @__PURE__ */ r("span", { children: [
        "Only show fields that need attention (",
        o,
        ")"
      ] })
    ] }),
    s.length === 0 ? /* @__PURE__ */ t("p", { className: "tb-note", children: "Nothing needs attention right now." }) : /* @__PURE__ */ t("div", { className: "tb-table-wrap", children: /* @__PURE__ */ r("table", { className: "tb-table", children: [
      /* @__PURE__ */ t("caption", { className: "tb-sr", children: "Answers by field" }),
      /* @__PURE__ */ t("thead", { children: /* @__PURE__ */ r("tr", { children: [
        /* @__PURE__ */ t("th", { scope: "col", children: "Field" }),
        /* @__PURE__ */ t("th", { scope: "col", children: "Status" }),
        /* @__PURE__ */ t("th", { scope: "col", children: "Answer" }),
        /* @__PURE__ */ t("th", { scope: "col", children: "What you said" })
      ] }) }),
      s.map((b) => /* @__PURE__ */ r("tbody", { children: [
        /* @__PURE__ */ t("tr", { children: /* @__PURE__ */ t("th", { scope: "rowgroup", colSpan: 4, className: "tb-section", children: b.section }) }),
        b.fields.map((l) => /* @__PURE__ */ r("tr", { "data-status": l.status, children: [
          /* @__PURE__ */ r("td", { children: [
            /* @__PURE__ */ t("div", { className: "tb-field-title", children: l.title || l.path }),
            l.title ? /* @__PURE__ */ t("div", { className: "tb-field-path tb-mono", children: l.path }) : null
          ] }),
          /* @__PURE__ */ t("td", { children: /* @__PURE__ */ t(ze, { status: l.status }) }),
          /* @__PURE__ */ t("td", { children: /* @__PURE__ */ t(je, { field: l }) }),
          /* @__PURE__ */ t("td", { children: l.quote ? /* @__PURE__ */ t("blockquote", { className: "tb-quote", children: `“${l.quote}”` }) : null })
        ] }, l.path))
      ] }, b.section))
    ] }) })
  ] });
}
function Oe({ detail: e, step: n, approving: a, exporting: i, onApprove: o, onExport: s }) {
  var y;
  const b = e.summary;
  if (n === "collecting" || !b) return null;
  const l = n === "approved";
  return /* @__PURE__ */ r(ee, { children: [
    /* @__PURE__ */ t(te, { children: l ? "Approved summary" : "Summary to approve" }),
    l ? null : /* @__PURE__ */ t("p", { className: "tb-note", style: { marginBottom: 8 }, children: "Check every line. This is exactly what will be saved once you approve." }),
    b.rows.length === 0 ? /* @__PURE__ */ t("p", { className: "tb-note", children: "The summary has no rows." }) : /* @__PURE__ */ t("ul", { className: "tb-summary", children: b.rows.map((p) => /* @__PURE__ */ r("li", { children: [
      /* @__PURE__ */ t("span", { className: "tb-summary-label", children: p.label }),
      /* @__PURE__ */ t("span", { className: "tb-summary-value", children: p.status === "skipped" ? /* @__PURE__ */ t("span", { className: "tb-muted", children: "Skipped on purpose" }) : A(p.value) })
    ] }, p.path)) }),
    /* @__PURE__ */ r("div", { className: "tb-hash", children: [
      /* @__PURE__ */ t("span", { className: "tb-muted", children: "Fingerprint of these answers (SHA-256)" }),
      /* @__PURE__ */ t("code", { className: "tb-mono", children: Te(b.hash) }),
      /* @__PURE__ */ t("span", { className: "tb-muted", children: "If any answer changes, the fingerprint changes and you approve again." })
    ] }),
    l ? /* @__PURE__ */ r(v, { children: [
      /* @__PURE__ */ r("div", { className: "tb-banner", "data-kind": "success", style: { marginTop: 14 }, role: "status", children: [
        /* @__PURE__ */ t(d, { name: "check" }),
        /* @__PURE__ */ t("div", { className: "tb-banner-body", children: /* @__PURE__ */ r("p", { children: [
          /* @__PURE__ */ t("strong", { children: "Approved" }),
          (y = e.approval) != null && y.at ? ` on ${R(e.approval.at)}` : "",
          ". You can download the approved answers."
        ] }) })
      ] }),
      /* @__PURE__ */ r("div", { className: "tb-export-row", children: [
        /* @__PURE__ */ r("button", { type: "button", className: "tb-btn", disabled: i !== null, onClick: () => s("json"), children: [
          /* @__PURE__ */ t(d, { name: "download" }),
          i === "json" ? "Preparing..." : "Download JSON"
        ] }),
        /* @__PURE__ */ r("button", { type: "button", className: "tb-btn", disabled: i !== null, onClick: () => s("markdown"), children: [
          /* @__PURE__ */ t(d, { name: "download" }),
          i === "markdown" ? "Preparing..." : "Download Markdown"
        ] })
      ] })
    ] }) : /* @__PURE__ */ r("div", { className: "tb-approve-row", children: [
      /* @__PURE__ */ r(
        "button",
        {
          type: "button",
          className: "tb-btn tb-btn-primary tb-btn-large",
          disabled: a,
          onClick: () => o(b.hash),
          children: [
            /* @__PURE__ */ t(d, { name: "shield", size: 18 }),
            a ? "Approving..." : "Approve this summary"
          ]
        }
      ),
      /* @__PURE__ */ t("span", { className: "tb-muted", children: "Only you can approve. The interviewer cannot." })
    ] })
  ] });
}
function De({
  detail: e,
  schemaTitle: n,
  approving: a,
  exporting: i,
  actionError: o,
  onBack: s,
  onApprove: b,
  onExport: l,
  onDismissError: y
}) {
  const p = ne(e.step), j = e.fields.filter((h) => h.status === "conflict"), w = e.counts.proposed + e.counts.conflict;
  return /* @__PURE__ */ r("div", { className: "tb-col", children: [
    /* @__PURE__ */ r("button", { type: "button", className: "tb-btn tb-back", onClick: s, children: [
      /* @__PURE__ */ t(d, { name: "back" }),
      "All interviews"
    ] }),
    /* @__PURE__ */ r("header", { className: "tb-detail-head", children: [
      /* @__PURE__ */ r("h2", { className: "tb-detail-title", children: [
        /* @__PURE__ */ t("span", { children: e.label || n }),
        /* @__PURE__ */ t(oe, { step: p })
      ] }),
      /* @__PURE__ */ r("div", { className: "tb-muted", children: [
        n,
        " · ",
        F(e.lang),
        " ·",
        " ",
        /* @__PURE__ */ r("span", { title: R(e.updatedAt), children: [
          "Updated ",
          re(e.updatedAt)
        ] })
      ] })
    ] }),
    /* @__PURE__ */ t(ie, { counts: e.counts }),
    /* @__PURE__ */ t("div", { className: "tb-counts", children: $.map((h) => /* @__PURE__ */ r("div", { className: "tb-count", "data-kind": h, "data-zero": e.counts[h] === 0, children: [
      /* @__PURE__ */ t("span", { className: "tb-count-num", children: e.counts[h] }),
      /* @__PURE__ */ t("span", { children: P[h] })
    ] }, h)) }),
    o ? /* @__PURE__ */ r("div", { className: "tb-banner", "data-kind": "error", role: "alert", children: [
      /* @__PURE__ */ t(d, { name: "alert" }),
      /* @__PURE__ */ r("div", { className: "tb-banner-body", children: [
        /* @__PURE__ */ t("p", { children: o.message }),
        /* @__PURE__ */ t("div", { className: "tb-banner-actions", children: /* @__PURE__ */ t("button", { type: "button", className: "tb-btn", onClick: y, children: "Dismiss" }) })
      ] })
    ] }) : null,
    p === "collecting" ? /* @__PURE__ */ r("div", { className: "tb-banner", role: "status", children: [
      /* @__PURE__ */ t(d, { name: "info" }),
      /* @__PURE__ */ t("div", { className: "tb-banner-body", children: /* @__PURE__ */ r("p", { children: [
        "The interviewer is still collecting answers",
        w > 0 ? `, and ${Ee(w, "answer still needs", "answers still need")} your attention` : "",
        ". Keep chatting. When everything is settled, the summary to approve appears here."
      ] }) })
    ] }) : null,
    p === "approval" ? /* @__PURE__ */ r("div", { className: "tb-banner", "data-kind": "action", role: "status", children: [
      /* @__PURE__ */ t(d, { name: "shield" }),
      /* @__PURE__ */ t("div", { className: "tb-banner-body", children: /* @__PURE__ */ r("p", { children: [
        /* @__PURE__ */ t("strong", { children: "Your turn." }),
        " Read the summary below. If it is right, approve it."
      ] }) })
    ] }) : null,
    /* @__PURE__ */ t($e, { fields: j }),
    /* @__PURE__ */ t(
      Oe,
      {
        detail: e,
        step: p,
        approving: a,
        exporting: i,
        onApprove: b,
        onExport: l
      }
    ),
    /* @__PURE__ */ r(ee, { children: [
      /* @__PURE__ */ t(te, { children: "All fields" }),
      /* @__PURE__ */ t(qe, { fields: e.fields })
    ] })
  ] });
}
function _e({ sessions: e, schemaTitles: n, selectedId: a, onSelect: i }) {
  return /* @__PURE__ */ t("ul", { className: "tb-list", "aria-label": "Interviews", children: e.map((o) => {
    const s = n[o.schemaId] ?? o.schemaId;
    return /* @__PURE__ */ t("li", { children: /* @__PURE__ */ r(
      "button",
      {
        type: "button",
        className: "tb-session",
        "aria-current": o.sessionId === a,
        onClick: () => i(o.sessionId),
        children: [
          /* @__PURE__ */ r("span", { className: "tb-session-head", children: [
            /* @__PURE__ */ t("span", { className: "tb-session-title", children: o.label || s }),
            /* @__PURE__ */ t(oe, { step: ne(o.step) })
          ] }),
          /* @__PURE__ */ t(ie, { counts: o.counts }),
          /* @__PURE__ */ t("span", { className: "tb-session-meta", children: /* @__PURE__ */ t("span", { children: ae(o.counts) }) }),
          /* @__PURE__ */ r("span", { className: "tb-session-meta", children: [
            o.label ? /* @__PURE__ */ t("span", { children: s }) : null,
            /* @__PURE__ */ t("span", { children: F(o.lang) }),
            /* @__PURE__ */ r("span", { title: R(o.updatedAt), children: [
              "Updated ",
              re(o.updatedAt)
            ] })
          ] })
        ]
      }
    ) }, o.sessionId);
  }) });
}
const Ue = `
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
`, I = "/apps/totophetbot-interviews/api", Pe = (e) => e.get(`${I}/sessions`).then((n) => n.sessions), Be = (e) => e.get(`${I}/schemas`).then((n) => n.schemas), Fe = (e, n) => e.get(`${I}/sessions/${n}`), He = (e, n, a) => e.post(`${I}/sessions/${n}/approve`, { hash: a }), Ye = (e, n, a) => e.get(`${I}/sessions/${n}/export?format=${a}`), Ve = {
  unauthorized: "The app did not accept this request. Reload the page and try again.",
  "unknown-session": "That interview no longer exists.",
  "unknown-schema": "That interview type is not available.",
  "bad-input": "The app could not read that request.",
  "not-ready": "This interview is not ready for approval yet. Keep answering in chat.",
  "hash-mismatch": "The answers changed while you were reviewing. Check the updated summary and approve again.",
  "not-approved": "Approve the summary first, then export it.",
  "changed-since-approval": "The answers changed after approval. Approve the new summary to export it.",
  "too-large": "That request was too large.",
  internal: "Something went wrong inside the app. Try again in a moment.",
  network: "The app did not answer. It may be restarting, so try again in a moment.",
  permission: "This page is not allowed to reach the app. Check the app permissions.",
  app_not_enabled: "The app is turned off. Enable it from the app library and reload."
}, X = /^[a-z][a-z0-9_-]{0,40}$/;
function z(e) {
  const n = typeof (e == null ? void 0 : e.status) == "number" ? e.status : 0, a = typeof (e == null ? void 0 : e.body) == "string" ? e.body : "";
  let i = "";
  if (a)
    try {
      const o = JSON.parse(a);
      typeof o.error == "string" && X.test(o.error) ? i = o.error : typeof o.code == "string" && X.test(o.code) && (i = o.code);
    } catch {
    }
  return i || (n === 403 ? i = "permission" : n > 0 ? i = `http-${n}` : i = "network"), { code: i, message: Ve[i] ?? `Something went wrong (${i}).` };
}
const Ge = 5e3;
function Ke() {
  try {
    const e = new URLSearchParams(window.location.search).get("session");
    return ke(e) ? e : null;
  } catch {
    return null;
  }
}
function Je() {
  const e = fe(), n = ge(), a = ve(), [i, o] = m(null), [s, b] = m([]), [l, y] = m(null), [p, j] = m(Ke), [w, h] = m(null), [se, q] = m(null), [le, k] = m(null), [ce, H] = m(!1), [de, Y] = m(null), [be, V] = m(!1), N = x(e);
  N.current = e;
  const G = x(a);
  G.current = a;
  const C = x(p);
  C.current = p;
  const L = n.active !== !1, K = x(L);
  K.current = L;
  const J = x(0), O = x(0), S = x(!0);
  E(() => (S.current = !0, () => {
    S.current = !1;
  }), []);
  const f = M(async (c = "now") => {
    if (c === "poll" && (O.current > 0 || document.hidden || !K.current)) return;
    const u = ++J.current, g = C.current;
    O.current += 1, c === "now" && V(!0);
    try {
      const [T, D] = await Promise.allSettled([
        Pe(N.current),
        g ? Fe(N.current, g) : Promise.resolve(null)
      ]);
      if (!S.current || u !== J.current) return;
      if (T.status === "fulfilled" ? (o(T.value), y(null)) : y(z(T.reason)), D.status === "fulfilled")
        h(D.value), q(null);
      else {
        const W = z(D.reason);
        q(W), W.code === "unknown-session" && h(null);
      }
    } finally {
      O.current -= 1, S.current && c === "now" && V(!1);
    }
  }, []);
  E(() => {
    let c = !1;
    return Be(N.current).then((u) => {
      c || b(u);
    }).catch(() => {
    }), () => {
      c = !0;
    };
  }, []), E(() => {
    f("now");
  }, [f, p]), E(() => {
    const c = window.setInterval(() => void f("poll"), Ge), u = () => {
      document.hidden || f("poll");
    };
    return document.addEventListener("visibilitychange", u), window.addEventListener("focus", u), () => {
      window.clearInterval(c), document.removeEventListener("visibilitychange", u), window.removeEventListener("focus", u);
    };
  }, [f]), E(() => {
    L && f("poll");
  }, [L, f]);
  const pe = M((c) => {
    j(c), h(null), q(null), k(null);
  }, []), ue = M(
    async (c) => {
      const u = C.current;
      if (u) {
        H(!0), k(null);
        try {
          await He(N.current, u, c), G.current("Summary approved.", { type: "success" });
        } catch (g) {
          k(z(g));
        } finally {
          S.current && H(!1);
        }
        await f("now");
      }
    },
    [f]
  ), he = M(async (c) => {
    const u = C.current;
    if (u) {
      Y(c), k(null);
      try {
        const g = await Ye(N.current, u, c), T = c === "json" ? "json" : "md";
        Ce(
          Ie(g.filename, `interview.${T}`),
          g.content,
          c === "json" ? "application/json" : "text/markdown"
        );
      } catch (g) {
        k(z(g));
      } finally {
        S.current && Y(null);
      }
    }
  }, []);
  return {
    sessions: i,
    schemas: s,
    listError: l,
    selectedId: p,
    detail: w && w.sessionId === p ? w : null,
    detailError: se,
    actionError: le,
    approving: ce,
    exporting: de,
    refreshing: be,
    select: pe,
    refresh: () => f("now"),
    approve: ue,
    exportAs: he,
    dismissActionError: () => k(null)
  };
}
function et() {
  const e = ye(), n = Je(), a = _(
    () => Object.fromEntries(n.schemas.map((o) => [o.id, o.title])),
    [n.schemas]
  ), i = n.selectedId !== null;
  return /* @__PURE__ */ r(v, { children: [
    /* @__PURE__ */ t(
      xe,
      {
        title: "Interviews",
        subtitle: "Review what the interviewer collected in chat, and approve it when it is right."
      }
    ),
    /* @__PURE__ */ r("div", { className: "px-6 pb-8 overflow-y-auto flex-1 min-h-0", children: [
      /* @__PURE__ */ t("style", { children: Ue }),
      /* @__PURE__ */ r("div", { className: "tb-root", "data-mode": e.mode === "dark" ? "dark" : "light", children: [
        n.listError ? /* @__PURE__ */ r("div", { className: "tb-banner", "data-kind": "error", role: "alert", style: { marginBottom: 14 }, children: [
          /* @__PURE__ */ t(d, { name: "alert" }),
          /* @__PURE__ */ r("div", { className: "tb-banner-body", children: [
            /* @__PURE__ */ t("p", { children: n.listError.message }),
            /* @__PURE__ */ t("div", { className: "tb-banner-actions", children: /* @__PURE__ */ t("button", { type: "button", className: "tb-btn", onClick: () => void n.refresh(), children: "Try again" }) })
          ] })
        ] }) : null,
        /* @__PURE__ */ r("div", { className: "tb-layout", "data-selected": i, children: [
          /* @__PURE__ */ r("div", { className: "tb-col tb-list-col", children: [
            /* @__PURE__ */ r("div", { className: "tb-toolbar", children: [
              /* @__PURE__ */ t("h2", { className: "tb-section-title", style: { margin: 0 }, children: "Your interviews" }),
              /* @__PURE__ */ r("button", { type: "button", className: "tb-btn", disabled: n.refreshing, onClick: () => void n.refresh(), children: [
                /* @__PURE__ */ t(d, { name: "refresh" }),
                n.refreshing ? "Refreshing..." : "Refresh"
              ] })
            ] }),
            n.sessions === null ? /* @__PURE__ */ t("p", { className: "tb-note", role: "status", children: "Loading interviews..." }) : n.sessions.length === 0 ? /* @__PURE__ */ r("div", { className: "tb-empty", children: [
              /* @__PURE__ */ t("h3", { children: "No interviews yet" }),
              /* @__PURE__ */ t("p", { children: "Interviews start in chat. Ask the interviewer agent to run one, and it will show up here for you to review and approve." }),
              n.schemas.length > 0 ? /* @__PURE__ */ t("ul", { "aria-label": "Interviews you can start", children: n.schemas.map((o) => /* @__PURE__ */ r("li", { children: [
                /* @__PURE__ */ t("strong", { children: o.title }),
                o.languages && o.languages.length > 0 ? /* @__PURE__ */ r("span", { className: "tb-muted", children: [
                  " (",
                  o.languages.map(F).join(", "),
                  ")"
                ] }) : null
              ] }, o.id)) }) : null
            ] }) : /* @__PURE__ */ t(
              _e,
              {
                sessions: n.sessions,
                schemaTitles: a,
                selectedId: n.selectedId,
                onSelect: n.select
              }
            )
          ] }),
          /* @__PURE__ */ t("div", { className: "tb-col tb-detail-col", children: n.detail ? /* @__PURE__ */ t(
            De,
            {
              detail: n.detail,
              schemaTitle: a[n.detail.schemaId] ?? n.detail.schemaId,
              approving: n.approving,
              exporting: n.exporting,
              actionError: n.actionError,
              onBack: () => n.select(null),
              onApprove: (o) => void n.approve(o),
              onExport: (o) => void n.exportAs(o),
              onDismissError: n.dismissActionError
            }
          ) : i && n.detailError ? /* @__PURE__ */ r("div", { className: "tb-banner", "data-kind": "error", role: "alert", children: [
            /* @__PURE__ */ t(d, { name: "alert" }),
            /* @__PURE__ */ r("div", { className: "tb-banner-body", children: [
              /* @__PURE__ */ t("p", { children: n.detailError.message }),
              /* @__PURE__ */ r("div", { className: "tb-banner-actions", children: [
                /* @__PURE__ */ t("button", { type: "button", className: "tb-btn", onClick: () => n.select(null), children: "Back to the list" }),
                /* @__PURE__ */ t("button", { type: "button", className: "tb-btn", onClick: () => void n.refresh(), children: "Try again" })
              ] })
            ] })
          ] }) : i ? /* @__PURE__ */ t("p", { className: "tb-note", role: "status", children: "Loading interview..." }) : /* @__PURE__ */ r("div", { className: "tb-empty", children: [
            /* @__PURE__ */ t("h3", { children: "Pick an interview" }),
            /* @__PURE__ */ t("p", { children: "Choose one on the left to see its answers, what you said, and the summary to approve." })
          ] }) })
        ] })
      ] })
    ] })
  ] });
}
export {
  et as default
};
