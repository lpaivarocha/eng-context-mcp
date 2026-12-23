#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export interface InitCliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

const USAGE_MESSAGE =
  "Usage: eng-context-mcp init <target-dir> [--with-demo] [--force]";

function buildMinimalProjectYaml(todayIso: string): string {
  return `# Ficha de exemplo de um sistema no catalogo GitOps (schema_version: 1)
# Copie este arquivo para projects/<seu-project-id>.yaml e ajuste os campos reais.
schema_version: 1
id: example-service
name: "Example Service API"
type: api # legacy | api | batch | frontend | library
domain: "Core"
business_group: "example-group"
owner: "squad-platform"
last_verified_at: "${todayIso}" # YYYY-MM-DD (opcional; > 90 dias = stale)

business_summary: >
  Servico de exemplo para demonstrar o contrato do eng-context-mcp.

tech:
  stack: ["Node.js", "TypeScript"]
  runtime: "Node 22"
  build_tool: "npm"
  repo_url: "https://git.example.internal/core/example-service"

ci_cd:
  provider: "github-actions" # azure-pipelines | github-actions | jenkins | none
  pipeline_url: "https://ci.example.internal/core/example-service"
  quality:
    sonarqube_enabled: true
    sonarqube_url: "https://sonar.example.internal/dashboard?id=example-service"

shared_resources:
  servers: []
  databases: []
  folders: []

critical_notes:
  - "Substitua este arquivo pelo primeiro sistema real do seu time via Pull Request."
`;
}

const MINIMAL_DEPENDENCIES_YAML = `# Grafo de dependencias entre sistemas (explicitas e invisiveis)
schema_version: 1
dependencies: []
# Exemplo:
# dependencies:
#   - from: api-a
#     to: batch-b
#     relation: generates_file # calls_api | generates_file | triggers | updates_table | must_run_before | co_changed_with
#     kind: hard # hard | implicit
#     reason: "Obrigatorio quando kind == implicit"
`;

function buildMinimalIncidentYaml(todayIso: string): string {
  return `schema_version: 1
id: inc-example-001
title: "Exemplo de incidente conhecido no example-service"
systems: ["example-service"]
symptoms:
  - "HTTP 503 durante pico de trafego"
root_cause: "Pool de conexoes subdimensionado na configuracao padrao."
resolution: "Ajustar limite do pool e reiniciar instancias de forma escalonada."
prevention: "Revisar limites de pool antes de campanhas de alto volume."
recorded_at: "${todayIso}"
`;
}

const MINIMAL_SKILLS_YAML = `schema_version: 1
skills:
  - id: pre-release-check
    title: "Checklist Pre-Release (MEP)"
    sdlc_stages: ["mep", "post-mep"] # refinement | dev | incident | mep | post-mep
    project_types: ["api", "batch", "legacy"] # legacy | api | batch | frontend | library
    stacks: ["Node.js", "TypeScript"]
    summary: "Valida dependencias diretas/implicitas, janela de deploy e plano de rollback."
    reference: "docs/skills/pre-release-check.md"
`;

const KNOWLEDGE_REPO_README = `# Engineering Knowledge Repository

Este repositório mantém o catálogo GitOps consumido pelo servidor MCP **read-only** \`eng-context-mcp\`.

## Estrutura
- \`projects/<project-id>.yaml\` — Ficha técnica e funcional de cada sistema.
- \`dependencies.yaml\` — Relações \`hard\` (técnicas) e \`implicit\` (conhecimento tribal com \`reason\`).
- \`incidents/<incident-id>.yaml\` — Incidentes resolvidos, sintomas, causa raiz e prevenção.
- \`skills/catalog.yaml\` — Checklists e skills recomendadas por etapa do SDLC.

## Como Atualizar (GitOps via Pull Request)
1. Nunca commite dados sensíveis, PII, senhas ou tokens.
2. Crie uma branch (\`docs/<slug>\` ou \`catalog/<project-id>\`), edite ou adicione os YAMLs e atualize \`last_verified_at\`.
3. Valide localmente antes de abrir o PR:
   \`\`\`bash
   npx eng-context-validate .
   # ou, com clone local do eng-context-mcp:
   node <path-to-eng-context-mcp>/dist/cli/validate.js .
   \`\`\`
4. Abra o Pull Request — o workflow \`.github/workflows/validate-knowledge.yml\` valida schemas e integridade referencial automaticamente.
`;

const CI_WORKFLOW_YAML = `name: Validate Engineering Knowledge

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout knowledge repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"

      # Opcao A: Checkout de tag fixa (ou commit SHA) do eng-context-mcp
      - name: Checkout eng-context-mcp validator
        uses: actions/checkout@v4
        with:
          repository: lpaivarocha/eng-context-mcp
          ref: v0.1.0 # Atualize para a tag estavel desejada ou commit SHA
          # token: \${{ secrets.ENG_CONTEXT_MCP_TOKEN }} # Necessario se o repo for privado
          path: .validator

      - name: Build and run knowledge validator
        run: |
          npm --prefix .validator ci
          npm --prefix .validator run build
          node .validator/dist/cli/validate.js .

      # Opcao B (Artifactory / npm interno): substitua os dois passos acima por:
      # - name: Run eng-context-validate
      #   run: npx eng-context-validate .
`;

function resolveDemoEnterpriseDir(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(currentDir, "../../examples/demo-enterprise"),
    path.resolve(currentDir, "../../../examples/demo-enterprise"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      return candidate;
    }
  }
  throw new Error(
    `Unable to locate bundled examples/demo-enterprise directory (searched: ${candidates.join(", ")})`,
  );
}

function collectFilesRecursive(
  baseDir: string,
  currentDir: string,
  targetMap: Map<string, string>,
): void {
  const entries = fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const absPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursive(baseDir, absPath, targetMap);
    } else if (entry.isFile()) {
      const relPath = path.relative(baseDir, absPath).replace(/\\/g, "/");
      targetMap.set(relPath, fs.readFileSync(absPath, "utf8"));
    }
  }
}

function buildScaffoldFiles(withDemo: boolean): Map<string, string> {
  const files = new Map<string, string>();
  const todayIso = new Date().toISOString().slice(0, 10);

  if (withDemo) {
    const demoDir = resolveDemoEnterpriseDir();
    collectFilesRecursive(demoDir, demoDir, files);
  } else {
    files.set("projects/example-service.yaml", buildMinimalProjectYaml(todayIso));
    files.set("dependencies.yaml", MINIMAL_DEPENDENCIES_YAML);
    files.set("incidents/inc-example-001.yaml", buildMinimalIncidentYaml(todayIso));
    files.set("skills/catalog.yaml", MINIMAL_SKILLS_YAML);
  }

  files.set("README.md", KNOWLEDGE_REPO_README);
  files.set(".github/workflows/validate-knowledge.yml", CI_WORKFLOW_YAML);
  return files;
}

function safeLstat(filePath: string): fs.Stats | null {
  try {
    return fs.lstatSync(filePath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

function inspectTargetPaths(
  targetDir: string,
  files: Map<string, string>,
  force: boolean,
): string | null {
  const conflicts: string[] = [];
  const safetyErrors: string[] = [];

  for (const relPath of files.keys()) {
    const parts = relPath.split("/");
    let current = targetDir;

    for (let i = 0; i < parts.length - 1; i += 1) {
      current = path.join(current, parts[i]);
      const parentStat = safeLstat(current);
      if (parentStat) {
        if (parentStat.isSymbolicLink()) {
          safetyErrors.push(
            `Refusing to traverse symlink directory: ${parts.slice(0, i + 1).join("/")}`,
          );
          break;
        }
        if (!parentStat.isDirectory()) {
          safetyErrors.push(
            `Parent path exists and is not a directory: ${parts.slice(0, i + 1).join("/")}`,
          );
          break;
        }
      }
    }

    const absPath = path.join(targetDir, relPath);
    const stat = safeLstat(absPath);
    if (!stat) {
      continue;
    }
    if (stat.isSymbolicLink()) {
      safetyErrors.push(`Refusing to write through symlink: ${relPath}`);
      continue;
    }
    if (stat.isDirectory()) {
      safetyErrors.push(`Target file path is an existing directory: ${relPath}`);
      continue;
    }
    if (!force) {
      conflicts.push(relPath);
    }
  }

  if (safetyErrors.length > 0) {
    return [
      `Cannot initialize knowledge repository (${targetDir}):`,
      ...safetyErrors.map((e) => `- ${e}`),
    ].join("\n");
  }

  if (conflicts.length > 0) {
    return [
      `Target directory already exists with initialized files (${targetDir}):`,
      ...conflicts.map((c) => `- ${c}`),
      "Aborted without overwriting. Re-run with --force to overwrite existing files.",
    ].join("\n");
  }

  return null;
}

export function runInitCli(args: string[]): InitCliResult {
  let targetDirArg: string | undefined;
  let withDemo = false;
  let force = false;

  for (const arg of args) {
    if (arg === "--with-demo") {
      withDemo = true;
    } else if (arg === "--force") {
      force = true;
    } else if (arg.startsWith("-")) {
      return {
        exitCode: 1,
        stdout: "",
        stderr: `Unknown option: ${arg}\n${USAGE_MESSAGE}`,
      };
    } else if (!targetDirArg) {
      targetDirArg = arg;
    } else {
      return {
        exitCode: 1,
        stdout: "",
        stderr: `Unexpected argument: ${arg}\n${USAGE_MESSAGE}`,
      };
    }
  }

  if (!targetDirArg) {
    return {
      exitCode: 1,
      stdout: "",
      stderr: USAGE_MESSAGE,
    };
  }

  const targetDir = path.resolve(targetDirArg);
  try {
    const targetStat = safeLstat(targetDir);
    if (targetStat) {
      if (targetStat.isSymbolicLink()) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Refusing to initialize through symlink target: ${targetDir}`,
        };
      }
      if (!targetStat.isDirectory()) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Target path exists and is not a directory: ${targetDir}`,
        };
      }
    }

    const files = buildScaffoldFiles(withDemo);
    const inspectionError = inspectTargetPaths(targetDir, files, force);
    if (inspectionError) {
      return {
        exitCode: 1,
        stdout: "",
        stderr: inspectionError,
      };
    }

    fs.mkdirSync(targetDir, { recursive: true });
    for (const [relPath, content] of files.entries()) {
      const absPath = path.join(targetDir, relPath);
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, content, "utf8");
    }

    return {
      exitCode: 0,
      stdout: [
        `Initialized knowledge repository (${withDemo ? "demo-enterprise" : "minimal"}): ${targetDir}`,
        `  files created: ${files.size}`,
        `Next step: validate with "npx eng-context-validate ${JSON.stringify(targetDirArg)}"`,
      ].join("\n"),
      stderr: "",
    };
  } catch (err) {
    return {
      exitCode: 1,
      stdout: "",
      stderr: `Failed to initialize knowledge repository: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

function resolveInvokedScriptUrl(): string | null {
  if (!process.argv[1]) {
    return null;
  }
  try {
    return pathToFileURL(fs.realpathSync(process.argv[1])).href;
  } catch {
    return pathToFileURL(path.resolve(process.argv[1])).href;
  }
}

if (import.meta.url === resolveInvokedScriptUrl()) {
  const result = runInitCli(process.argv.slice(2));
  if (result.stdout) {
    process.stdout.write(`${result.stdout}\n`);
  }
  if (result.stderr) {
    process.stderr.write(`${result.stderr}\n`);
  }
  process.exitCode = result.exitCode;
}
