import type { KnowledgeBase } from "./loader.js";
import type { SdlcStage, SkillEntry } from "./schemas.js";

export interface RecommendSkillsOptions {
  projectId?: string;
  stage?: SdlcStage;
  stack?: string;
  limit?: number;
}

export interface SkillRecommendation {
  id: string;
  title: string;
  summary: string;
  reference: string;
  sdlc_stages: SdlcStage[];
  project_types: SkillEntry["project_types"];
  stacks: string[];
  match_reasons: string[];
}

export interface RecommendSkillsResult {
  filters: {
    project_id: string | null;
    stage: SdlcStage | null;
    stack: string | null;
  };
  total_matches: number;
  results: SkillRecommendation[];
}

function tokenizeStack(value: string): string[] {
  return value
    .trim()
    .toLowerCase()
    .split(/[\s/]+/)
    .filter((t) => t.length > 0);
}

function stackMatches(skillStacks: string[], targetStack: string): boolean {
  const normalizedTarget = targetStack.trim().toLowerCase();
  if (!normalizedTarget) {
    return false;
  }
  const targetTokens = tokenizeStack(normalizedTarget);

  return skillStacks.some((rawSkill) => {
    const normalizedSkill = rawSkill.trim().toLowerCase();
    if (!normalizedSkill) {
      return false;
    }
    if (normalizedSkill === normalizedTarget) {
      return true;
    }
    const skillTokens = tokenizeStack(normalizedSkill);
    return (
      targetTokens.every((t) => skillTokens.includes(t)) ||
      skillTokens.every((t) => targetTokens.includes(t))
    );
  });
}

export function recommendSkills(
  kb: KnowledgeBase,
  options: RecommendSkillsOptions = {},
): RecommendSkillsResult {
  const limit = Math.max(0, options.limit ?? 5);
  const project = options.projectId
    ? kb.projectsById.get(options.projectId)
    : undefined;

  if (options.projectId && !project) {
    throw new Error(`Project not found: ${options.projectId}`);
  }

  const hasFilters = Boolean(project || options.stage || options.stack);

  if (!hasFilters) {
    const allResults: SkillRecommendation[] = kb.skills
      .slice(0, limit)
      .map((skill) => ({
        id: skill.id,
        title: skill.title,
        summary: skill.summary,
        reference: skill.reference,
        sdlc_stages: skill.sdlc_stages,
        project_types: skill.project_types,
        stacks: skill.stacks,
        match_reasons: ["catalog"],
      }));

    return {
      filters: { project_id: null, stage: null, stack: null },
      total_matches: kb.skills.length,
      results: allResults,
    };
  }

  const scored: Array<{ skill: SkillEntry; score: number; reasons: string[] }> =
    [];

  for (const skill of kb.skills) {
    const reasons: string[] = [];
    let score = 0;

    if (options.stage) {
      if (!skill.sdlc_stages.includes(options.stage)) {
        continue;
      }
      score += 3;
      reasons.push(`stage:${options.stage}`);
    }

    if (options.stack) {
      if (!stackMatches(skill.stacks, options.stack)) {
        continue;
      }
      score += 3;
      reasons.push(`stack:${options.stack}`);
    }

    if (project) {
      let projectMatched = false;
      if (skill.project_types.includes(project.type)) {
        score += 2;
        reasons.push(`project_type:${project.type}`);
        projectMatched = true;
      }
      const projectStacks = project.tech?.stack ?? [];
      for (const projStack of projectStacks) {
        if (stackMatches(skill.stacks, projStack)) {
          score += 2;
          reasons.push(`project_stack:${projStack}`);
          projectMatched = true;
        }
      }
      if (!projectMatched) {
        continue;
      }
    }

    if (score > 0) {
      scored.push({ skill, score, reasons });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.skill.id.localeCompare(b.skill.id);
  });

  return {
    filters: {
      project_id: options.projectId ?? null,
      stage: options.stage ?? null,
      stack: options.stack ?? null,
    },
    total_matches: scored.length,
    results: scored.slice(0, limit).map(({ skill, reasons }) => ({
      id: skill.id,
      title: skill.title,
      summary: skill.summary,
      reference: skill.reference,
      sdlc_stages: skill.sdlc_stages,
      project_types: skill.project_types,
      stacks: skill.stacks,
      match_reasons: reasons,
    })),
  };
}
