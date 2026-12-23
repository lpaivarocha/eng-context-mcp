import type { KnowledgeBase } from "./loader.js";
import type { DependencyEdge, Project } from "./schemas.js";

export interface ImpactHop {
  project_id: string;
  project_name: string;
  depth: number;
  via_from: string;
  via_to: string;
  relation: DependencyEdge["relation"];
  kind: DependencyEdge["kind"];
  reason?: string;
}

export interface SharedResourceMatch {
  category: "business_group" | "database" | "folder" | "server";
  value: string;
}

export interface SharedResourceNeighbor {
  project_id: string;
  project_name: string;
  shared_on: SharedResourceMatch[];
}

export interface ImpactAnalysisOptions {
  targetId: string;
  maxDepth?: number;
  includeMermaid?: boolean;
}

export interface ImpactAnalysisResult {
  target_id: string;
  target_name: string;
  max_depth: number;
  upstream: {
    hard: ImpactHop[];
    implicit: ImpactHop[];
  };
  downstream: {
    hard: ImpactHop[];
    implicit: ImpactHop[];
  };
  shared_resource_neighbors: SharedResourceNeighbor[];
  mermaid?: string;
}

function compareHops(a: ImpactHop, b: ImpactHop): number {
  return (
    a.depth - b.depth ||
    a.project_id.localeCompare(b.project_id) ||
    a.relation.localeCompare(b.relation) ||
    a.via_from.localeCompare(b.via_from) ||
    a.via_to.localeCompare(b.via_to)
  );
}

function traverseDirection(
  kb: KnowledgeBase,
  targetId: string,
  direction: "upstream" | "downstream",
  maxDepth: number,
): { hard: ImpactHop[]; implicit: ImpactHop[]; edges: DependencyEdge[] } {
  const visitedNodes = new Set<string>([targetId]);
  const visitedEdges = new Set<string>();
  const traversedEdges: DependencyEdge[] = [];
  const hard: ImpactHop[] = [];
  const implicit: ImpactHop[] = [];

  const queue: Array<{ nodeId: string; depth: number }> = [
    { nodeId: targetId, depth: 0 },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= maxDepth) {
      continue;
    }

    const matchingEdges = kb.dependencies
      .filter((edge) =>
        direction === "downstream"
          ? edge.from === current.nodeId
          : edge.to === current.nodeId,
      )
      .sort((a, b) =>
        `${a.from}|${a.to}|${a.relation}|${a.kind}`.localeCompare(
          `${b.from}|${b.to}|${b.relation}|${b.kind}`,
        ),
      );

    for (const edge of matchingEdges) {
      const neighborId = direction === "downstream" ? edge.to : edge.from;
      const edgeKey = `${edge.from}|${edge.to}|${edge.relation}|${edge.kind}`;

      if (neighborId === targetId || visitedEdges.has(edgeKey)) {
        continue;
      }

      visitedEdges.add(edgeKey);
      traversedEdges.push(edge);

      const neighbor = kb.projectsById.get(neighborId);
      const hop: ImpactHop = {
        project_id: neighborId,
        project_name: neighbor?.name ?? neighborId,
        depth: current.depth + 1,
        via_from: edge.from,
        via_to: edge.to,
        relation: edge.relation,
        kind: edge.kind,
        ...(edge.reason ? { reason: edge.reason } : {}),
      };

      if (edge.kind === "hard") {
        hard.push(hop);
      } else {
        implicit.push(hop);
      }

      if (!visitedNodes.has(neighborId)) {
        visitedNodes.add(neighborId);
        queue.push({ nodeId: neighborId, depth: current.depth + 1 });
      }
    }
  }

  hard.sort(compareHops);
  implicit.sort(compareHops);

  return { hard, implicit, edges: traversedEdges };
}

function findSharedResourceNeighbors(
  kb: KnowledgeBase,
  target: Project,
): SharedResourceNeighbor[] {
  const targetServers = new Set(target.shared_resources?.servers ?? []);
  const targetDatabases = new Set(target.shared_resources?.databases ?? []);
  const targetFolders = new Set(target.shared_resources?.folders ?? []);
  const targetGroup = target.business_group;

  const neighbors: SharedResourceNeighbor[] = [];

  for (const candidate of kb.projects) {
    if (candidate.id === target.id) {
      continue;
    }

    const sharedOn: SharedResourceMatch[] = [];

    if (targetGroup && candidate.business_group === targetGroup) {
      sharedOn.push({ category: "business_group", value: targetGroup });
    }
    for (const server of new Set(candidate.shared_resources?.servers ?? [])) {
      if (targetServers.has(server)) {
        sharedOn.push({ category: "server", value: server });
      }
    }
    for (const db of new Set(candidate.shared_resources?.databases ?? [])) {
      if (targetDatabases.has(db)) {
        sharedOn.push({ category: "database", value: db });
      }
    }
    for (const folder of new Set(candidate.shared_resources?.folders ?? [])) {
      if (targetFolders.has(folder)) {
        sharedOn.push({ category: "folder", value: folder });
      }
    }

    if (sharedOn.length > 0) {
      sharedOn.sort(
        (a, b) =>
          a.category.localeCompare(b.category) ||
          a.value.localeCompare(b.value),
      );
      neighbors.push({
        project_id: candidate.id,
        project_name: candidate.name,
        shared_on: sharedOn,
      });
    }
  }

  neighbors.sort((a, b) => a.project_id.localeCompare(b.project_id));
  return neighbors;
}

function sanitizeMermaidId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function escapeMermaidLabel(label: string): string {
  return label.replace(/[\r\n]+/g, " ").replace(/"/g, "'");
}

function buildMermaidIdMap(sortedNodes: string[]): Map<string, string> {
  const used = new Set<string>();
  const mapping = new Map<string, string>();
  for (const id of sortedNodes) {
    const base = sanitizeMermaidId(id);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      candidate = `${base}_${suffix}`;
      suffix += 1;
    }
    used.add(candidate);
    mapping.set(id, candidate);
  }
  return mapping;
}

function buildMermaidDiagram(
  kb: KnowledgeBase,
  target: Project,
  edges: DependencyEdge[],
): string {
  const lines: string[] = ["flowchart LR"];
  const nodeIds = new Set<string>([target.id]);

  const uniqueEdges = new Map<string, DependencyEdge>();
  for (const edge of edges) {
    const key = `${edge.from}|${edge.to}|${edge.relation}|${edge.kind}`;
    uniqueEdges.set(key, edge);
    nodeIds.add(edge.from);
    nodeIds.add(edge.to);
  }

  const sortedNodes = Array.from(nodeIds).sort((a, b) => a.localeCompare(b));
  const mermaidIds = buildMermaidIdMap(sortedNodes);

  for (const id of sortedNodes) {
    const project = kb.projectsById.get(id);
    const label =
      id === target.id
        ? `${project?.name ?? id} (${id}) [TARGET]`
        : `${project?.name ?? id} (${id})`;
    lines.push(`  ${mermaidIds.get(id)!}["${escapeMermaidLabel(label)}"]`);
  }

  const sortedEdges = Array.from(uniqueEdges.values()).sort((a, b) =>
    `${a.from}|${a.to}|${a.relation}|${a.kind}`.localeCompare(
      `${b.from}|${b.to}|${b.relation}|${b.kind}`,
    ),
  );

  for (const edge of sortedEdges) {
    const fromId = mermaidIds.get(edge.from)!;
    const toId = mermaidIds.get(edge.to)!;
    if (edge.kind === "hard") {
      lines.push(`  ${fromId} -->|${edge.relation}| ${toId}`);
    } else {
      lines.push(`  ${fromId} -.->|${edge.relation} (implicit)| ${toId}`);
    }
  }

  return lines.join("\n");
}

export function analyzeImpact(
  kb: KnowledgeBase,
  options: ImpactAnalysisOptions,
): ImpactAnalysisResult {
  const target = kb.projectsById.get(options.targetId);
  if (!target) {
    throw new Error(`Project not found: ${options.targetId}`);
  }

  const maxDepth = options.maxDepth ?? 3;
  const includeMermaid = options.includeMermaid ?? true;

  const upstream = traverseDirection(kb, target.id, "upstream", maxDepth);
  const downstream = traverseDirection(kb, target.id, "downstream", maxDepth);
  const sharedResourceNeighbors = findSharedResourceNeighbors(kb, target);

  const result: ImpactAnalysisResult = {
    target_id: target.id,
    target_name: target.name,
    max_depth: maxDepth,
    upstream: {
      hard: upstream.hard,
      implicit: upstream.implicit,
    },
    downstream: {
      hard: downstream.hard,
      implicit: downstream.implicit,
    },
    shared_resource_neighbors: sharedResourceNeighbors,
  };

  if (includeMermaid) {
    result.mermaid = buildMermaidDiagram(kb, target, [
      ...upstream.edges,
      ...downstream.edges,
    ]);
  }

  return result;
}
