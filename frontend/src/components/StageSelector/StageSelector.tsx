import { StageCard } from "./StageCard";
import { useAppStore } from "../../stores/appStore";

export const StageSelector = () => {
  const setStage = useAppStore((s) => s.setStage);
  const stages = [
    { stage: 1, title: "Reactive Chatbot", description: "Stateless LLM baseline with minimal guardrails.", accent: "bg-stage1" },
    { stage: 2, title: "Single Agent with Tools", description: "Autonomous agent with Code Interpreter and Web Search tools.", accent: "bg-stage2" },
    { stage: 3, title: "HIL Multi-Agent", description: "Manager-led crew with clarifications and transparency.", accent: "bg-stage3" },
    { stage: 4, title: "Autonomous Multi-Agent", description: "Fully autonomous collaboration with self-critique. (Placeholder)", accent: "bg-stage4" },
    { stage: 5, title: "HIL Multi-Agent System", description: "Human-in-the-loop multi-agent system. (Placeholder)", accent: "bg-stage5" },
  ] as const;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {stages.map((s) => (
        <StageCard
          key={s.stage}
          stage={s.stage}
          title={s.title}
          description={s.description}
          accent={s.accent}
          onSelect={(stage) => setStage(stage)}
        />
      ))}
    </div>
  );
};


