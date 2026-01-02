// Research citations for productivity measurement
export const RESEARCH_CITATIONS = [
  {
    id: "dell2023",
    authors: "Dell'Acqua, F., McFowland, E., Mollick, E., et al.",
    title: "Navigating the Jagged Technological Frontier: Field Experimental Evidence of the Effects of AI on Knowledge Worker Productivity and Quality",
    journal: "Harvard Business School Working Paper",
    year: 2023,
    finding: "Consultants using GPT-4 completed 12.2% more tasks, 25.1% faster, with 40% higher quality output.",
    multiplier: 1.25, // 25.1% faster
    url: "https://www.hbs.edu/faculty/Pages/item.aspx?num=64700",
  },
  {
    id: "brynjolfsson2023",
    authors: "Brynjolfsson, E., Li, D., & Raymond, L.",
    title: "Generative AI at Work",
    journal: "National Bureau of Economic Research (NBER)",
    year: 2023,
    finding: "Customer support agents using AI assistants saw 14% increase in productivity, with novice workers improving by 35%.",
    multiplier: 1.14, // 14% average
    url: "https://www.nber.org/papers/w31161",
  },
  {
    id: "peng2023",
    authors: "Peng, S., Kalliamvakou, E., Cihon, P., & Demirer, M.",
    title: "The Impact of AI on Developer Productivity: Evidence from GitHub Copilot",
    journal: "arXiv preprint",
    year: 2023,
    finding: "Developers using GitHub Copilot completed tasks 55.8% faster than those without.",
    multiplier: 1.558, // 55.8% faster
    url: "https://arxiv.org/abs/2302.06590",
  },
] as const;

export type StageRun = {
  stage: number;
  startedAt: number;
  completedAt?: number;
  duration?: number;
};

export type ProductivityMetrics = {
  aiTimeMs: number;
  estimatedHumanTimeMs: number;
  timeSavedMs: number;
  productivityGain: number;
  weightedMultiplier: number;
  stageBreakdown: {
    stage: number;
    aiTime: number;
    humanEquivalent: number;
    saved: number;
  }[];
};

// Weighted multiplier based on research studies
export const WEIGHTED_MULTIPLIER = 
  (RESEARCH_CITATIONS[0].multiplier * 0.4) + // Dell'Acqua - knowledge work
  (RESEARCH_CITATIONS[1].multiplier * 0.3) + // Brynjolfsson - support tasks  
  (RESEARCH_CITATIONS[2].multiplier * 0.3);  // Peng - coding tasks

// Calculate productivity metrics
export function calculateProductivity(stageRuns: StageRun[]): ProductivityMetrics {
  // Calculate total agent time from stage runs
  const totalAgentTimeMs = stageRuns.reduce((acc, run) => {
    if (run.duration) return acc + run.duration;
    if (run.completedAt) return acc + (run.completedAt - run.startedAt);
    return acc;
  }, 0);

  // Estimated human time = AI time * multiplier (if human did this without AI)
  const estimatedHumanTimeMs = totalAgentTimeMs * WEIGHTED_MULTIPLIER;
  const timeSavedMs = estimatedHumanTimeMs - totalAgentTimeMs;
  const productivityGain = totalAgentTimeMs > 0 
    ? ((estimatedHumanTimeMs / totalAgentTimeMs) - 1) * 100 
    : 0;

  // Per-stage breakdown
  const stageBreakdown = stageRuns.map((run) => {
    const duration = run.duration || (run.completedAt ? run.completedAt - run.startedAt : 0);
    const humanEquiv = duration * WEIGHTED_MULTIPLIER;
    return {
      stage: run.stage,
      aiTime: duration,
      humanEquivalent: humanEquiv,
      saved: humanEquiv - duration,
    };
  });

  return {
    aiTimeMs: totalAgentTimeMs,
    estimatedHumanTimeMs,
    timeSavedMs,
    productivityGain,
    weightedMultiplier: WEIGHTED_MULTIPLIER,
    stageBreakdown,
  };
}

// Format duration for display
export function formatProductivityDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}

