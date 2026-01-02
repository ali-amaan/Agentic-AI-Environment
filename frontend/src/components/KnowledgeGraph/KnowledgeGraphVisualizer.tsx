import { useEffect, useRef, useState, useCallback, forwardRef } from "react";
import { InteractiveNvlWrapper } from "@neo4j-nvl/react";
import type { Node, Relationship, NVL, HitTargets } from "@neo4j-nvl/base";
import type { MouseEventCallbacks } from "@neo4j-nvl/react";
import type { GraphNode, GraphRelationship } from "../../utils/api";

interface KnowledgeGraphVisualizerProps {
  nodes: GraphNode[];
  relationships: GraphRelationship[];
}

// Color mapping for different entity types
const getNodeColor = (labels: string[]): string => {
  const labelsLower = labels.map(l => l.toLowerCase()).join(" ");
  
  if (labelsLower.includes("person")) return "#FFB6C1"; // Light pink
  if (labelsLower.includes("organization")) return "#87CEEB"; // Sky blue
  if (labelsLower.includes("concept")) return "#98FB98"; // Pale green
  if (labelsLower.includes("metric")) return "#F0E68C"; // Khaki
  if (labelsLower.includes("episodic")) return "#DDA0DD"; // Plum
  if (labelsLower.includes("entity")) return "#B0C4DE"; // Light steel blue
  if (labelsLower.includes("community")) return "#FFD700"; // Gold
  
  return "#D3D3D3"; // Light gray default
};

// Convert API nodes to NVL format - let the layout algorithm position them
const convertNodes = (apiNodes: GraphNode[]): Node[] => {
  return apiNodes.map((node) => ({
    id: node.id,
    captions: [{ value: node.caption || node.properties?.name || node.id.slice(0, 12) }],
    color: getNodeColor(node.labels),
    size: 30,
  }));
};

// Convert API relationships to NVL format
const convertRelationships = (apiRels: GraphRelationship[]): Relationship[] => {
  return apiRels.map(rel => ({
    id: rel.id,
    from: rel.from,
    to: rel.to,
    captions: [{ value: rel.caption || rel.type }],
    color: "#888888",
  }));
};

export const KnowledgeGraphVisualizer = forwardRef<HTMLDivElement, KnowledgeGraphVisualizerProps>(
  ({ nodes, relationships }, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const nvlRef = useRef<NVL | null>(null);
  const [nvlNodes, setNvlNodes] = useState<Node[]>([]);
  const [nvlRelationships, setNvlRelationships] = useState<Relationship[]>([]);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [isLayoutDone, setIsLayoutDone] = useState(false);

  // Convert data when props change
  useEffect(() => {
    if (nodes.length === 0) return;
    
    setNvlNodes(convertNodes(nodes));
    setNvlRelationships(convertRelationships(relationships));
    setIsLayoutDone(false);
  }, [nodes, relationships]);

  // Fit to view after layout completes
  const handleLayoutDone = useCallback(() => {
    console.log("Layout done, fitting to view...");
    setIsLayoutDone(true);
    
    // Fit the graph to view after layout is done
    if (nvlRef.current) {
      const nodeIds = nvlRef.current.getNodes().map(n => n.id);
      console.log("Fitting", nodeIds.length, "nodes");
      nvlRef.current.fit(nodeIds, { animated: true, maxZoom: 1.2 });
    }
  }, []);

  // Handle node click
  const handleNodeClick = useCallback((node: Node, hitTargets: HitTargets, evt: MouseEvent) => {
    const originalNode = nodes.find(n => n.id === node.id);
    setSelectedNode(originalNode || null);
  }, [nodes]);

  // Handle background click
  const handleCanvasClick = useCallback(() => {
    setSelectedNode(null);
  }, []);

  // Combine refs - must be before any early returns to follow Rules of Hooks
  const combinedRef = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node;
    if (typeof ref === "function") {
      ref(node);
    } else if (ref) {
      ref.current = node;
    }
  }, [ref]);

  // Mouse event callbacks for InteractiveNvlWrapper
  const mouseEventCallbacks: MouseEventCallbacks = {
    onNodeClick: handleNodeClick,
    onCanvasClick: handleCanvasClick,
    onZoom: true,
    onPan: true,
    onDrag: true,
  };

  if (nvlNodes.length === 0) {
    return (
      <div ref={combinedRef} className="flex items-center justify-center h-full text-slate-400">
        <div className="text-center">
          <p className="text-lg">No nodes/relationships found in the knowledge graph</p>

        </div>
      </div>
    );
  }

  return (
    <div ref={combinedRef} className="w-full h-full relative">
      {/* Graph visualization */}
      <div className="absolute inset-0">
        <InteractiveNvlWrapper
          ref={nvlRef}
          nodes={nvlNodes}
          rels={nvlRelationships}
          nvlOptions={{
            layout: "d3Force",
            initialZoom: 1,
            minZoom: 0.05,
            maxZoom: 5,
            allowDynamicMinZoom: true,
          }}
          nvlCallbacks={{
            onLayoutDone: handleLayoutDone,
            onLayoutComputing: (isComputing: boolean) => {
              console.log("Layout computing:", isComputing);
              if (!isComputing) {
                setIsLayoutDone(true);
              }
            },
          }}
          mouseEventCallbacks={mouseEventCallbacks}
          style={{ width: "100%", height: "100%" }}
        />
      </div>
      
      {/* Loading indicator while layout is computing */}
      {!isLayoutDone && nvlNodes.length > 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50 pointer-events-none">
          <div className="text-center">
            <div className="inline-block w-8 h-8 border-4 border-slate-600 border-t-emerald-400 rounded-full animate-spin mb-2" />
            <p className="text-slate-400 text-sm">Computing layout...</p>
          </div>
        </div>
      )}

      {/* Node details panel */}
      {selectedNode && (
        <div className="absolute top-4 right-4 w-80 bg-slate-800/95 backdrop-blur-sm border border-slate-600 rounded-lg p-4 shadow-xl max-h-[60%] overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-lg font-semibold text-white truncate">
              {selectedNode.properties?.name || selectedNode.caption || "Node Details"}
            </h4>
            <button
              onClick={() => setSelectedNode(null)}
              className="text-slate-400 hover:text-white transition-colors"
            >
              ✕
            </button>
          </div>
          
          {/* Labels */}
          {selectedNode.labels.length > 0 && (
            <div className="mb-3">
              <span className="text-xs text-slate-400 uppercase tracking-wide">Labels</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {selectedNode.labels.map((label, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 text-xs rounded-full bg-slate-700 text-slate-300"
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Properties */}
          <div>
            <span className="text-xs text-slate-400 uppercase tracking-wide">Properties</span>
            <div className="mt-1 space-y-1">
              {Object.entries(selectedNode.properties)
                .filter(([key]) => !key.toLowerCase().includes("embedding"))
                .map(([key, value]) => (
                  <div key={key} className="text-sm">
                    <span className="text-slate-400">{key}:</span>{" "}
                    <span className="text-slate-200">
                      {typeof value === "object" 
                        ? JSON.stringify(value).slice(0, 100) 
                        : String(value).slice(0, 200)}
                      {String(value).length > 200 && "..."}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-slate-800/90 backdrop-blur-sm border border-slate-600 rounded-lg p-3 text-xs">
        <div className="text-slate-400 font-medium mb-2">Legend</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#FFB6C1" }} />
            <span className="text-slate-300">Person</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#87CEEB" }} />
            <span className="text-slate-300">Organization</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#98FB98" }} />
            <span className="text-slate-300">Concept</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#B0C4DE" }} />
            <span className="text-slate-300">Entity</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#DDA0DD" }} />
            <span className="text-slate-300">Episodic</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#D3D3D3" }} />
            <span className="text-slate-300">Other</span>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="absolute top-4 left-4 bg-slate-800/90 backdrop-blur-sm border border-slate-600 rounded-lg px-3 py-2 text-sm">
        <span className="text-slate-300">
          <span className="text-white font-medium">{nodes.length}</span> nodes, {" "}
          <span className="text-white font-medium">{relationships.length}</span> relationships
        </span>
      </div>
    </div>
  );
});

KnowledgeGraphVisualizer.displayName = "KnowledgeGraphVisualizer";

