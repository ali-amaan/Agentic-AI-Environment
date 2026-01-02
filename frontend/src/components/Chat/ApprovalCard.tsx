import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Button } from "../shared/Button";
import { useAppStore } from "../../stores/appStore";
import type { ApprovalRequest } from "../../stores/appStore";
import type { WSMessage } from "../../types";

type Props = {
  approval: ApprovalRequest;
  send: (msg: WSMessage) => void;
};

// Icons for different tool types
const ToolIcon = ({ type }: { type: string }) => {
  if (type === "human_guidance") {
    return (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    );
  }
  if (type === "analysis_plan") {
    return (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
      </svg>
    );
  }
  if (type === "code_interpreter" || type === "python") {
    return (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 0C5.372 0 0 5.372 0 12s5.372 12 12 12 12-5.372 12-12S18.628 0 12 0zm-.5 4.5h1v1h-1v-1zm-2 2h5v1H9.5v-1zm-1 2h7v1h-7v-1zm-.5 2h8v1H8v-1zm0 2h8v1H8v-1zm.5 2h7v1h-7v-1zm1 2h5v1h-5v-1zm1.5 2h2v1h-2v-1z"/>
      </svg>
    );
  }
  if (type === "search_web" || type === "web") {
    return (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
    );
  }
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
};

type HumanGuidanceData = {
  type: "human_guidance";
  decision: string;
  options: string[];
  recommendation: string;
  risk_level: "low" | "medium" | "high";
  notes?: string;
};

type ParsedProposal = {
  toolType: string;
  toolLabel: string;
  code?: string;
  query?: string;
  args?: Record<string, unknown>;
  rawText: string;
  humanGuidance?: HumanGuidanceData;
};

function parseProposal(proposal: string): ParsedProposal {
  // Check for Human Guidance Request (Stage 3) - JSON format
  try {
    const parsed = JSON.parse(proposal);
    if (parsed.type === "human_guidance") {
      return {
        toolType: "human_guidance",
        toolLabel: "Human Guidance",
        rawText: proposal,
        humanGuidance: parsed as HumanGuidanceData,
      };
    }
  } catch {
    // Not JSON, continue with other checks
  }

  // Legacy check for markdown Human Guidance Request
  if (proposal.includes("**Human Guidance Request**")) {
    return {
      toolType: "human_guidance",
      toolLabel: "Human Guidance",
      rawText: proposal,
    };
  }

  // Check for Analysis Plan (Stage 2 Single Agent with Tools)
  const planMatch = proposal.match(/\*\*Proposed Analysis Plan:\*\*\s*([\s\S]*)/);
  if (planMatch) {
    return {
      toolType: "analysis_plan",
      toolLabel: "Analysis Plan",
      rawText: planMatch[1].trim(),
    };
  }

  // Check for Code Interpreter / Python code
  const pythonMatch = proposal.match(/\*\*Run Python Code\*\*\s*```python\n([\s\S]*?)```/);
  if (pythonMatch) {
    return {
      toolType: "code_interpreter",
      toolLabel: "Run Python Code",
      code: pythonMatch[1].trim(),
      rawText: proposal,
    };
  }

  // Check for Web Search
  const searchMatch = proposal.match(/\*\*Web Search\*\*\s*Query:\s*(.+?)(?:\n|$)/);
  if (searchMatch) {
    const numMatch = proposal.match(/Results:\s*(\d+)/);
    return {
      toolType: "search_web",
      toolLabel: "Web Search",
      query: searchMatch[1].trim(),
      args: numMatch ? { num_results: parseInt(numMatch[1], 10) } : undefined,
      rawText: proposal,
    };
  }

  // Check for old Tool: format
  const lines = proposal.split("\n");
  const toolLine = lines.find((l) => l.toLowerCase().startsWith("tool:"));
  const argsLine = lines.find((l) => l.toLowerCase().startsWith("args:"));
  
  if (toolLine) {
    const tool = toolLine.split(":").slice(1).join(":").trim();
    let args: Record<string, unknown> | undefined;
    if (argsLine) {
      const raw = argsLine.split(":").slice(1).join(":").trim();
      try {
        args = JSON.parse(raw);
      } catch {
        // ignore
      }
    }
    return {
      toolType: tool,
      toolLabel: tool,
      args,
      rawText: proposal,
    };
  }

  // Fallback
  return {
    toolType: "unknown",
    toolLabel: "Tool Action",
    rawText: proposal,
  };
}

export const ApprovalCard = ({ approval, send }: Props) => {
  const upsert = useAppStore((s) => s.upsertApproval);
  const [instructions, setInstructions] = useState("");
  const [showInstructions, setShowInstructions] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  const parsed = useMemo(() => parseProposal(approval.proposal), [approval.proposal]);

  const handle = (approved: boolean) => {
    const trimmedInstructions = instructions.trim();
    
    // Build the final instructions including selected option
    let finalInstructions = "";
    if (parsed.humanGuidance && selectedOption !== null) {
      const optionText = parsed.humanGuidance.options[selectedOption];
      finalInstructions = `Selected Option ${selectedOption + 1}: ${optionText}`;
      if (trimmedInstructions) {
        finalInstructions += `\n\nAdditional Instructions: ${trimmedInstructions}`;
      }
    } else if (trimmedInstructions) {
      finalInstructions = trimmedInstructions;
    }
    
    const message = { 
      type: "approval_response", 
      id: approval.id, 
      approved,
      ...(finalInstructions ? { instructions: finalInstructions } : {}),
    } as WSMessage;
    
    // Log extensively for debugging
    console.log("===========================================");
    console.log("[ApprovalCard] SENDING APPROVAL RESPONSE");
    console.log("[ApprovalCard] approval.id:", approval.id);
    console.log("[ApprovalCard] approved:", approved);
    console.log("[ApprovalCard] selectedOption:", selectedOption);
    console.log("[ApprovalCard] full message:", JSON.stringify(message));
    console.log("===========================================");
    
    // Send FIRST, then update UI
    send(message);
    
    // Update local state after sending
    upsert({ ...approval, status: approved ? "approved" : "rejected" });
  };

  if (approval.status !== "pending") return null;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="max-w-2xl rounded-xl border border-amber-500/30 bg-amber-500/5 backdrop-blur-sm p-4"
    >
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
          <ToolIcon type={parsed.toolType} />
        </div>
        
        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] font-medium uppercase tracking-wider text-amber-400">
              Approval Required
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-[10px] text-slate-500">{approval.agent}</span>
          </div>

          {/* Tool label */}
          <div className="text-sm font-semibold text-emerald-300 mb-2">
            {parsed.toolLabel}
          </div>

          {/* Python code display */}
          {parsed.code && (
            <div className="mb-3">
              <pre className="text-xs text-slate-200 bg-slate-900/80 border border-slate-700/60 rounded-lg p-3 overflow-x-auto max-h-64 overflow-y-auto">
                <code>{parsed.code}</code>
              </pre>
            </div>
          )}

          {/* Web search query */}
          {parsed.query && (
            <div className="mb-3 p-2 bg-slate-900/60 rounded-lg border border-slate-700/40">
              <div className="text-xs text-slate-400 mb-1">Search Query</div>
              <div className="text-sm text-slate-200">{parsed.query}</div>
              {parsed.args?.num_results && (
                <div className="text-xs text-slate-500 mt-1">
                  Requesting {String(parsed.args.num_results)} results
                </div>
              )}
            </div>
          )}

          {/* Human guidance display - structured format */}
          {parsed.toolType === "human_guidance" && parsed.humanGuidance && (
            <div className="mb-3 space-y-3">
              {/* Decision */}
              <div className="p-3 bg-slate-900/60 rounded-lg border border-slate-700/40">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Decision</div>
                <div className="text-sm text-slate-100 font-medium">
                  {parsed.humanGuidance.decision}
                </div>
              </div>

              {/* Options - Selectable */}
              {parsed.humanGuidance.options.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">
                    Select an Option
                  </div>
                  <div className="grid gap-2">
                    {parsed.humanGuidance.options.map((option, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedOption(idx)}
                        className={`flex items-start gap-3 p-3 rounded-lg border text-left transition-all ${
                          selectedOption === idx
                            ? "bg-emerald-500/15 border-emerald-500/50 ring-1 ring-emerald-500/30"
                            : "bg-slate-800/50 border-slate-700/30 hover:bg-slate-800/80 hover:border-slate-600/50"
                        }`}
                      >
                        {/* Radio indicator */}
                        <span className={`flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 transition-all ${
                          selectedOption === idx
                            ? "border-emerald-400 bg-emerald-500"
                            : "border-slate-500 bg-transparent"
                        }`}>
                          {selectedOption === idx && (
                            <span className="w-2 h-2 rounded-full bg-white" />
                          )}
                        </span>
                        {/* Option number and text */}
                        <div className="flex-1">
                          <span className={`text-xs font-medium ${
                            selectedOption === idx ? "text-emerald-300" : "text-slate-400"
                          }`}>
                            Option {idx + 1}
                          </span>
                          <p className={`text-sm mt-0.5 ${
                            selectedOption === idx ? "text-slate-100" : "text-slate-300"
                          }`}>
                            {option}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommendation */}
              {parsed.humanGuidance.recommendation && (
                <div className="p-3 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
                  <div className="flex items-center gap-2 mb-1">
                    <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <div className="text-[10px] uppercase tracking-wider text-emerald-400">Recommendation</div>
                  </div>
                  <div className="text-sm text-slate-200">
                    {parsed.humanGuidance.recommendation}
                  </div>
                </div>
              )}

              {/* Risk Level & Notes row */}
              <div className="flex items-center gap-3">
                {/* Risk Level Badge */}
                <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium ${
                  parsed.humanGuidance.risk_level === "high" 
                    ? "bg-red-500/20 text-red-300 border border-red-500/30" 
                    : parsed.humanGuidance.risk_level === "medium"
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    : "bg-green-500/20 text-green-300 border border-green-500/30"
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    parsed.humanGuidance.risk_level === "high" 
                      ? "bg-red-400" 
                      : parsed.humanGuidance.risk_level === "medium"
                      ? "bg-amber-400"
                      : "bg-green-400"
                  }`} />
                  {parsed.humanGuidance.risk_level.charAt(0).toUpperCase() + parsed.humanGuidance.risk_level.slice(1)} Risk
                </div>
              </div>

              {/* Notes */}
              {parsed.humanGuidance.notes && (
                <div className="p-2 bg-slate-800/40 rounded-lg border border-slate-700/30">
                  <div className="flex items-start gap-2">
                    <svg className="w-3.5 h-3.5 text-slate-500 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <div className="text-xs text-slate-400 leading-relaxed">
                      {parsed.humanGuidance.notes}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Human guidance display - legacy markdown format fallback */}
          {parsed.toolType === "human_guidance" && !parsed.humanGuidance && (
            <div className="mb-3 p-3 bg-slate-900/60 rounded-lg border border-orange-500/30">
              <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                {parsed.rawText.replace("**Human Guidance Request**\n", "")}
              </div>
            </div>
          )}

          {/* Analysis plan display */}
          {parsed.toolType === "analysis_plan" && (
            <div className="mb-3 p-3 bg-slate-900/60 rounded-lg border border-slate-700/40">
              <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap prose prose-invert prose-sm max-w-none">
                {parsed.rawText}
              </div>
            </div>
          )}

          {/* Generic args display */}
          {parsed.toolType !== "analysis_plan" && !parsed.code && !parsed.query && parsed.args && (
            <pre className="text-xs text-slate-200 bg-slate-900/60 border border-slate-700/60 rounded-lg p-2 overflow-x-auto mb-3">
              {JSON.stringify(parsed.args, null, 2)}
            </pre>
          )}

          {/* Fallback to raw text */}
          {parsed.toolType !== "analysis_plan" && parsed.toolType !== "human_guidance" && !parsed.code && !parsed.query && !parsed.args && (
            <p className="text-sm text-slate-200 leading-relaxed mb-3 whitespace-pre-wrap">
              {parsed.rawText}
            </p>
          )}

          {/* Instructions toggle and input */}
          <div className="mb-3">
            <button
              type="button"
              onClick={() => setShowInstructions(!showInstructions)}
              className="text-xs text-slate-400 hover:text-slate-300 transition-colors flex items-center gap-1"
            >
              <svg 
                className={`w-3 h-3 transition-transform ${showInstructions ? 'rotate-90' : ''}`} 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
              {showInstructions ? "Hide additional instructions" : "Add instructions (optional)"}
            </button>
            
            {showInstructions && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2"
              >
                <textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Provide additional context, modifications, or specific requirements for this tool call..."
                  className="w-full px-3 py-2 text-sm bg-slate-900/60 border border-slate-700/50 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/20 resize-none"
                  rows={3}
                />
                <div className="text-[10px] text-slate-500 mt-1">
                  These instructions will be passed to the agent when you approve the action.
                </div>
              </motion.div>
            )}
          </div>
          
          {/* Actions */}
          <div className="flex gap-2">
            <Button 
              intent="primary" 
              onClick={() => handle(true)} 
              className="text-xs px-4 py-1.5"
              disabled={parsed.humanGuidance && parsed.humanGuidance.options.length > 0 && selectedOption === null}
            >
              <span className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                {parsed.humanGuidance && selectedOption !== null
                  ? `Approve Option ${selectedOption + 1}`
                  : parsed.humanGuidance && parsed.humanGuidance.options.length > 0
                  ? "Select an Option"
                  : instructions.trim() 
                  ? "Approve with Instructions" 
                  : parsed.toolType === "analysis_plan" 
                    ? "Execute Plan" 
                    : "Approve"}
              </span>
            </Button>
            <Button 
              intent="ghost" 
              onClick={() => handle(false)} 
              className="text-xs px-4 py-1.5"
            >
              <span className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                {parsed.toolType === "analysis_plan" ? "Revise Plan" : "Reject"}
              </span>
            </Button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
