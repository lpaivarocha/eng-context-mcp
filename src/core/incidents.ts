import type { KnowledgeBase } from "./loader.js";
import type { Incident } from "./schemas.js";

export interface IncidentSearchOptions {
  query: string;
  systemId?: string;
  limit?: number;
}

export interface IncidentSummary {
  id: string;
  title: string;
  systems: string[];
  recorded_at: string;
  symptoms: string[];
  root_cause: string;
  resolution: string;
  prevention?: string;
}

export interface IncidentSearchResult {
  query: string;
  system_id: string | null;
  total_matches: number;
  results: IncidentSummary[];
}

function toSummary(incident: Incident): IncidentSummary {
  return {
    id: incident.id,
    title: incident.title,
    systems: incident.systems,
    recorded_at: incident.recorded_at,
    symptoms: incident.symptoms,
    root_cause: incident.root_cause,
    resolution: incident.resolution,
    ...(incident.prevention ? { prevention: incident.prevention } : {}),
  };
}

function scoreIncident(incident: Incident, normalizedQuery: string, tokens: string[]): number {
  const haystack = [
    incident.id,
    incident.title,
    ...incident.systems,
    ...incident.symptoms,
    incident.root_cause,
    incident.resolution,
    incident.prevention ?? "",
  ]
    .join("\n")
    .toLowerCase();

  let score = 0;
  if (haystack.includes(normalizedQuery)) {
    score += 10;
  }
  for (const token of tokens) {
    if (haystack.includes(token)) {
      score += 2;
    }
  }
  return score;
}

export function searchKnownIncidents(
  kb: KnowledgeBase,
  options: IncidentSearchOptions,
): IncidentSearchResult {
  const limit = Math.max(0, options.limit ?? 5);
  const normalizedQuery = options.query.trim().toLowerCase();
  const tokens = Array.from(
    new Set(
      normalizedQuery
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0),
    ),
  );

  let candidates = kb.incidents;
  if (options.systemId) {
    candidates = candidates.filter((inc) =>
      inc.systems.includes(options.systemId!),
    );
  }

  let matched: Incident[];
  if (tokens.length === 0) {
    matched = candidates;
  } else {
    matched = candidates
      .map((incident) => ({
        incident,
        score: scoreIncident(incident, normalizedQuery, tokens),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }
        const dateCmp = b.incident.recorded_at.localeCompare(
          a.incident.recorded_at,
        );
        return dateCmp !== 0
          ? dateCmp
          : a.incident.id.localeCompare(b.incident.id);
      })
      .map((entry) => entry.incident);
  }

  return {
    query: options.query,
    system_id: options.systemId ?? null,
    total_matches: matched.length,
    results: matched.slice(0, limit).map(toSummary),
  };
}
