/**
 * FAST-LANE prompts of the local autopilot. Every prompt starts with the
 * safety rules; GitHub values only ever appear inside a DONNÉES_GITHUB block.
 */
import { AGENT_SAFETY_RULES, formatGithubData } from "./x200-autopilot-guard.mjs";

const HEADER = "MODE X200 FAST-LANE — FEDORA LOCAL AUTOPILOT.";

export function taskSummary(task) {
  return JSON.stringify({
    id: task.id,
    title: task.title,
    objective: task.objective,
    priority: task.priority,
    status: task.status,
    scope: task.scope,
    acceptanceCriteria: task.acceptanceCriteria,
    tests: task.tests,
    risk: task.risk,
    requiresHuman: task.requiresHuman,
    nextAction: task.nextAction,
  }, null, 2);
}

function githubSection(githubContext) {
  if (!githubContext) {
    return "Données GitHub : indisponibles pour ce cycle. Ne conclus rien sur la CI ; laisse la tâche en l'état.";
  }
  return `Données GitHub collectées par le superviseur :\n${formatGithubData("superviseur", githubContext)}`;
}

/**
 * @param backlog       parsed backlog.json
 * @param selectedTask  next PRÊTE task chosen by scripts/next-task.mjs, or null
 * @param githubContext structured CI data and trusted comments, or null
 */
export function buildFastLanePrompt(backlog, { selectedTask = null, githubContext = null } = {}) {
  const active = backlog.tasks.filter((task) => task.status === "EN_COURS");
  if (active.length) {
    return `${HEADER}\n\n${AGENT_SAFETY_RULES}\n\nUn agent précédent s'est arrêté ou cette session reprend du travail actif. Lis AGENTS.md, .cursor/rules/clevones.mdc, backlog.json et TASK_REPORT.md. Inspecte HEAD, git status, claims et preuves. Reprends sans rejouer un effet externe incertain. Continue les tâches EN_COURS suivantes jusqu'à quality-gate, rapport et commit local. Si un bail doit être renouvelé, fais-le avec x200:claim. Si un effet externe est incertain, bloque seulement cette tâche et poursuis une tâche indépendante admissible. Ne touche jamais .env, secrets, production, migration réelle, merge, main ou paiement réel.\n\nTâches actives:\n${active.map(taskSummary).join("\n\n")}`;
  }

  const inControl = backlog.tasks.filter((task) => task.status === "EN_CONTRÔLE");
  if (inControl.length) {
    return `${HEADER}\n\n${AGENT_SAFETY_RULES}\n\nRéconcilie les tâches EN_CONTRÔLE ci-dessous avec les données CI fournies plus bas (job quality, SHA, lane). Si quality = SUCCESS sur le bon SHA et que les critères sont satisfaits, finalise la tâche, mets à jour les preuves et rapports de façon compacte et fais un commit local. Sinon, ne change pas son statut. Un commentaire [X100-CI] n'est pas bloquant. Ne fusionne pas, ne pousse pas, ne déploie pas.\n\n${githubSection(githubContext)}\n\nTâches en contrôle:\n${inControl.map(taskSummary).join("\n\n")}`;
  }

  if (selectedTask && !selectedTask.requiresHuman) {
    return `${HEADER}\n\n${AGENT_SAFETY_RULES}\n\nExécute la tâche ci-dessous de bout en bout. Commence par lire AGENTS.md, PROJECT_CONTEXT.md, PRODUCT_GOAL.md, backlog.json, TASK_REPORT.md et .cursor/rules/clevones.mdc, puis valide x200. Réserve la tâche avec x200:claim, travaille uniquement dans son scope, satisfais les critères, lance les contrôles adaptés, mets à jour TASK_REPORT.md + reports/tasks/<ID>.md + backlog.json de façon compacte, puis fais un commit local. Zéro doublon. Après 3 échecs identiques, change de stratégie ou bloque la tâche avec diagnostic. Ne modifie jamais .env ni les secrets. Aucun merge, push, déploiement, migration production, auth/MFA production, suppression de données ou paiement réel.\n\nTâche cible:\n${taskSummary(selectedTask)}`;
  }

  return null;
}
