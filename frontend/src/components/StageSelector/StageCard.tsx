import { Button } from "../shared/Button";

type Props = {
  stage: 1 | 2 | 3 | 4 | 5;
  title: string;
  description: string;
  accent: string;
  onSelect: (stage: 1 | 2 | 3 | 4 | 5) => void;
};

export const StageCard = ({ stage, title, description, accent, onSelect }: Props) => (
  <div className="rounded-2xl border border-white/10 bg-white/5 p-4 flex flex-col justify-between hover:-translate-y-1 transition-transform">
    <div className="flex items-center justify-between mb-3">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Stage {stage}</p>
        <h3 className="text-lg font-semibold text-white">{title}</h3>
      </div>
      <span className={`h-3 w-3 rounded-full ${accent}`} />
    </div>
    <p className="text-sm text-slate-200 flex-1">{description}</p>
    <div className="mt-4">
      <Button intent="ghost" className="w-full" onClick={() => onSelect(stage)}>
        Select Stage {stage}
      </Button>
    </div>
  </div>
);


