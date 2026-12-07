"use client";

// T-25 RUN A: sessions tree with collapsible children and timeline chips,
// ported from views.js sesstreeNode (2950-2974) and renderSessionsTree
// (2979-2999). The toggle/timeline affordances keep the legacy data
// attributes (data-sesstree-toggle / data-tsession / data-tprofile) so tests
// can find them; collapse state is client-side, exactly like the legacy
// `sesstreeCollapsed` set. Only roots with children render, sorted by cost.
import { useMemo, useState } from "react";

import TranscriptModal from "../sessions-logs/TranscriptModal";
import type { TranscriptSession } from "../sessions-logs/TranscriptModal";
import { fmt, srcBadge, treeRoots, treeSub } from "../../lib/detail/derive";
import type { TreeNode } from "../../lib/detail/types";
import { ago } from "../../lib/home-board/format";

const isFailing = (node: TreeNode): boolean => {
  const reason = String(node.end_reason ?? "");
  return /error|fail/i.test(reason) && reason !== "(running)";
};

function NodeRow({
  node,
  profile,
  depth,
  collapsed,
  onToggle,
  onTimeline,
}: {
  node: TreeNode;
  profile: string;
  depth: number;
  collapsed: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onTimeline: (t: TranscriptSession) => void;
}) {
  const id = String(node.id ?? "");
  const children = node.children ?? [];
  const hasKids = children.length > 0;
  const hide = collapsed.has(id);
  const dur =
    node.started && node.ended
      ? ago(Math.max(0, (+(node.ended ?? 0) || 0) - (+(node.started ?? 0) || 0)))
      : node.started
        ? "running"
        : "\u2014";
  const failing = isFailing(node);
  const childCount = +(node.child_count ?? 0) || 0;
  const failedCount = +(node.failed_child_count ?? 0) || 0;
  const rollup = hasKids
    ? ` (own + ${childCount} descendant${childCount === 1 ? "" : "s"}` +
      (failedCount ? `, ${failedCount} failed` : "") +
      ") "
    : "";
  const cost = +(node.cost ?? 0) || 0;
  return (
    <>
      <div
        className={`sesstree-row${failing ? " sesstree-row-failed" : ""}`}
        style={{ paddingLeft: `${depth * 1.25}rem` }}
      >
        {hasKids ? (
          <button
            type="button"
            className="sesstree-toggle"
            data-sesstree-toggle={id}
            aria-expanded={hide ? "false" : "true"}
            aria-label={`${hide ? "Expand" : "Collapse"} children of ${node.title}`}
            onClick={() => onToggle(id)}
          >
            {hide ? "▸" : "▾"}
          </button>
        ) : (
          <span className="sesstree-toggle-spacer" />
        )}
        <span className="sesstree-title" title={id}>
          {node.title}
        </span>
        <span className="chip sesstree-chip">{srcBadge(node.source)}</span>
        <span className="muted sesstree-model">{node.model || "\u2014"}</span>
        <span className="muted sesstree-dur">{dur}</span>
        <span className="muted sesstree-tok">{fmt(node.tok)} tok</span>
        <span className="sesstree-cost">
          {`$${cost.toFixed(4)}`}
          {node.cost_is_actual === false ? (
            <span className="muted" style={{ fontSize: "var(--fs-xs)" }}> (est.)</span>
          ) : null}
          {hasKids ? (
            <span className="muted" style={{ fontSize: "var(--fs-xs)" }}>{rollup}</span>
          ) : null}
        </span>
        <span className={`chip sesstree-endreason${failing ? " sesstree-endreason-failed" : ""}`}>
          {node.end_reason || "(none)"}
        </span>
        <button
          type="button"
          className="chip lntimelinebtn"
          data-tsession={id}
          data-tprofile={profile}
          data-title={node.title}
          title={`${node.title} — view timeline`}
          onClick={() => onTimeline({ id, profile, title: String(node.title ?? "") })}
        >
          Timeline
        </button>
      </div>
      {hasKids && !hide ? (
        <div className="sesstree-children">
          {children.map((child) => (
            <NodeRow
              key={String(child.id ?? "")}
              node={child}
              profile={profile}
              depth={depth + 1}
              collapsed={collapsed}
              onToggle={onToggle}
              onTimeline={onTimeline}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

export default function SessionsTree({
  roots,
  profile,
}: {
  roots: readonly TreeNode[];
  profile: string;
}) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [transcript, setTranscript] = useState<TranscriptSession | null>(null);
  const toggle = (id: string): void => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  // renderSessionsTree (2979-2999): only roots that actually have children;
  // a childless root is an ordinary session and stays in the per-model table.
  const withKids = useMemo(
    () => treeRoots(roots),
    [roots],
  );
  const sub = treeSub(withKids);
  return (
    <div id="sesstree" className="sesstree">
      {sub ? (
        <p className="muted" id="sesstreesub" data-parents={withKids.length}>
          {sub}
        </p>
      ) : null}
      {!withKids.length ? (
        <p className="muted" id="sesstreeempty">
          No parent/child sessions in this range.
        </p>
      ) : (
        withKids.map((root) => (
          <NodeRow
            key={String(root.id ?? "")}
            node={root}
            profile={profile}
            depth={0}
            collapsed={collapsed}
            onToggle={toggle}
            onTimeline={setTranscript}
          />
        ))
      )}
      <TranscriptModal session={transcript} onClose={() => setTranscript(null)} />
    </div>
  );
}
