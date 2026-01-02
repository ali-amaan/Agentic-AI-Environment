export const LoadingSpinner = () => (
  <div className="flex items-center gap-2 text-slate-200 text-sm">
    <span className="h-2 w-2 animate-ping rounded-full bg-slate-200" />
    <span className="h-2 w-2 animate-ping rounded-full bg-slate-200 delay-150" />
    <span className="h-2 w-2 animate-ping rounded-full bg-slate-200 delay-300" />
    <span>Thinking...</span>
  </div>
);


