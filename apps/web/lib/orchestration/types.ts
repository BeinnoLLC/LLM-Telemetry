// T-25 RUN A (LLMTELEMET-296): types for the Orchestration view, mirroring
// detect_orchestration.py via build_dashboard.py (`data["orchestration"] =
// {nodes, edges}`) — legacy comment views.js:3534-3536.
export interface OrchNode {
  id: string;
  name: string;
  kind: string; // hermes | pi | other
}

export interface OrchEdge {
  from: string;
  to: string;
  type: string;
  count: number;
  last?: string;
}

export interface Orchestration {
  nodes: OrchNode[];
  edges: OrchEdge[];
}

/** ORCH_KIND (views.js:3538) — lane label + token colour per node kind. */
export const ORCH_KIND: Record<string, [string, string]> = {
  hermes: ["Hermes", "var(--accent)"],
  pi: ["PI", "var(--c-ok)"],
};

export interface OrchLaneNode {
  node: OrchNode;
  x: number;
  y: number;
  label: string;
  colour: string;
}

export interface OrchPath {
  d: string;
  width: number;
  from: string;
  to: string;
  type: string;
  count: number;
  mx: number;
  my: number;
}

export interface OrchLayout {
  w: number;
  h: number;
  laneNodes: OrchLaneNode[];
  paths: OrchPath[];
  maxc: number;
}
