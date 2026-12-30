import React, { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, Search, ZoomIn, ZoomOut } from 'lucide-react';
import { GraphNode, GraphNodeLayer, MatchCategory, PersonaId, StudyKnowledgeGraph } from '../types';
import { matchTagSymbol, matchTagTextClass } from '../personas';

interface KnowledgeGraphProps {
  graph: StudyKnowledgeGraph;
  activePersona: PersonaId;
  onJumpToReview: (activityId?: string) => void;
}

const LAYERS: Array<{ id: GraphNodeLayer; title: string; subtitle: string; x: number }> = [
  { id: 'protocol', title: 'Protocol Nodes', subtitle: 'Endpoints & Eligibility', x: 105 },
  { id: 'activity', title: 'SoA Activities', subtitle: 'USDM v4 Schedule', x: 325 },
  { id: 'ecrf', title: 'eCRF Forms', subtitle: 'CDASH Library Match', x: 545 },
  { id: 'editcheck', title: 'Edit Checks', subtitle: 'Executable Rules', x: 765 },
  { id: 'sdtm', title: 'SDTM Domains', subtitle: 'SDTMIG v3.4', x: 985 },
];

const NODE_W = 176;
const NODE_H = 54;

export const KnowledgeGraph: React.FC<KnowledgeGraphProps> = ({
  graph,
  activePersona,
  onJumpToReview,
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<'ALL' | MatchCategory>('ALL');
  const [zoom, setZoom] = useState(1);

  const visibleNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return graph.nodes.filter((n) => {
      if (tagFilter !== 'ALL' && n.matchCategory && n.matchCategory !== tagFilter) return false;
      if (tagFilter !== 'ALL' && !n.matchCategory) return false;
      if (!q) return true;
      return (
        n.id.toLowerCase().includes(q) ||
        n.label.toLowerCase().includes(q) ||
        n.sublabel.toLowerCase().includes(q) ||
        n.citation.m11Section.toLowerCase().includes(q)
      );
    });
  }, [graph.nodes, query, tagFilter]);

  const layout = useMemo(() => {
    const byLayer: Record<GraphNodeLayer, GraphNode[]> = {
      protocol: [],
      activity: [],
      ecrf: [],
      editcheck: [],
      sdtm: [],
    };
    for (const node of graph.nodes) {
      byLayer[node.layer].push(node);
    }
    const maxCount = Math.max(1, ...Object.values(byLayer).map((arr) => arr.length));
    const canvasH = Math.max(460, maxCount * 74 + 104);
    const coords: Record<string, { x: number; y: number }> = {};

    for (const layer of LAYERS) {
      const list = byLayer[layer.id];
      const totalH = list.length * 70;
      const startY = 82 + (canvasH - 104 - totalH) / 2;
      list.forEach((node, idx) => {
        coords[node.id] = {
          x: layer.x,
          y: startY + idx * 70,
        };
      });
    }

    return { coords, canvasW: 1095, canvasH };
  }, [graph.nodes]);

  const activeNodeId = hoveredNodeId ?? selectedNodeId;

  // Compute bidirectional connected subgraph (upstream + downstream)
  const connected = useMemo(() => {
    const nodeSet = new Set<string>();
    const edgeSet = new Set<string>();
    if (!activeNodeId) return { nodeSet, edgeSet };

    nodeSet.add(activeNodeId);
    // Downstream BFS
    const downQueue = [activeNodeId];
    const seenDown = new Set([activeNodeId]);
    while (downQueue.length) {
      const curr = downQueue.shift()!;
      for (const e of graph.edges) {
        if (e.source === curr) {
          edgeSet.add(e.id);
          nodeSet.add(e.target);
          if (!seenDown.has(e.target)) {
            seenDown.add(e.target);
            downQueue.push(e.target);
          }
        }
      }
    }
    // Upstream BFS
    const upQueue = [activeNodeId];
    const seenUp = new Set([activeNodeId]);
    while (upQueue.length) {
      const curr = upQueue.shift()!;
      for (const e of graph.edges) {
        if (e.target === curr) {
          edgeSet.add(e.id);
          nodeSet.add(e.source);
          if (!seenUp.has(e.source)) {
            seenUp.add(e.source);
            upQueue.push(e.source);
          }
        }
      }
    }
    return { nodeSet, edgeSet };
  }, [activeNodeId, graph.edges]);

  const selectedNode = useMemo(
    () =>
      graph.nodes.find((n) => n.id === selectedNodeId) ??
      graph.nodes.find((n) => n.matchCategory === 'New') ??
      graph.nodes[0] ??
      null,
    [graph.nodes, selectedNodeId]
  );

  const visibleIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const upstreamNodes = useMemo(() => {
    if (!selectedNode) return [];
    return graph.edges
      .filter((e) => e.target === selectedNode.id)
      .map((e) => graph.nodes.find((n) => n.id === e.source))
      .filter((n): n is GraphNode => Boolean(n));
  }, [graph, selectedNode]);

  const downstreamNodes = useMemo(() => {
    if (!selectedNode) return [];
    return graph.edges
      .filter((e) => e.source === selectedNode.id)
      .map((e) => graph.nodes.find((n) => n.id === e.target))
      .filter((n): n is GraphNode => Boolean(n));
  }, [graph, selectedNode]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search node ID, form, or M11 section..."
              className="w-64 rounded-md border border-[#CBD5E1] bg-white py-1.5 pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-md bg-[#F1F5F9] p-1">
            {(['ALL', 'Reused', 'Modified', 'New'] as const).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setTagFilter(tag)}
                className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  tagFilter === tag
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tag === 'ALL' ? 'All nodes' : `${matchTagSymbol(tag)} ${tag}`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-3 text-xs text-[#475569] lg:flex">
            <span className="font-mono tabular-nums">{graph.nodes.length} nodes</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{graph.edges.length} edges</span>
            <span aria-hidden="true">·</span>
            <span>Proposed: ≥0.85 Reused / 0.60–0.84 Modified / &lt;0.60 New</span>
          </div>
          <div className="flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
              aria-label="Zoom out graph"
              className="rounded p-1 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-10 text-center font-mono text-[11px] tabular-nums text-[#334155]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
              aria-label="Zoom in graph"
              className="rounded p-1 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setSelectedNodeId(null);
                setQuery('');
                setTagFilter('ALL');
              }}
              aria-label="Reset graph view"
              className="rounded p-1 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Viewport */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
        {/* Interactive SVG Canvas */}
        <div className="overflow-auto rounded-lg border border-[#E2E8F0] bg-white">
          <div
            style={{
              width: `${Math.round(layout.canvasW * zoom)}px`,
              minWidth: '100%',
            }}
          >
            <svg
              viewBox={`0 0 ${layout.canvasW} ${layout.canvasH}`}
              className="block w-full select-none"
              role="img"
              aria-label="Bidirectional Study Knowledge Graph tracing Protocol Endpoints to SDTM Domains"
            >
              {/* Subtle column lane headers */}
              {LAYERS.map((layer, idx) => (
                <g key={layer.id}>
                  <rect
                    x={layer.x - NODE_W / 2 - 12}
                    y={0}
                    width={NODE_W + 24}
                    height={layout.canvasH}
                    fill={idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF'}
                    opacity={0.7}
                  />
                  <line
                    x1={layer.x - NODE_W / 2 - 12}
                    y1={0}
                    x2={layer.x - NODE_W / 2 - 12}
                    y2={layout.canvasH}
                    stroke="#E2E8F0"
                    strokeWidth={1}
                  />
                  <text
                    x={layer.x}
                    y={28}
                    textAnchor="middle"
                    className="fill-[#0F172A] text-[12px] font-semibold"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {layer.title}
                  </text>
                  <text
                    x={layer.x}
                    y={46}
                    textAnchor="middle"
                    className="fill-[#64748B] text-[10px]"
                  >
                    {layer.subtitle}
                  </text>
                  <line
                    x1={layer.x - NODE_W / 2 - 12}
                    y1={58}
                    x2={layer.x + NODE_W / 2 + 12}
                    y2={58}
                    stroke="#E2E8F0"
                    strokeWidth={1}
                  />
                </g>
              ))}

              {/* Edges */}
              {graph.edges.map((edge) => {
                const src = layout.coords[edge.source];
                const dst = layout.coords[edge.target];
                if (!src || !dst) return null;

                const isHighlighted = connected.edgeSet.has(edge.id);
                const isFilteredOut =
                  (tagFilter !== 'ALL' || query.trim() !== '') &&
                  !visibleIdSet.has(edge.source) &&
                  !visibleIdSet.has(edge.target);

                const x1 = src.x + NODE_W / 2;
                const y1 = src.y + NODE_H / 2;
                const x2 = dst.x - NODE_W / 2;
                const y2 = dst.y + NODE_H / 2;
                const mx = (x1 + x2) / 2;
                const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;

                return (
                  <path
                    key={edge.id}
                    d={d}
                    fill="none"
                    stroke={isHighlighted ? '#1D4ED8' : '#CBD5E1'}
                    strokeWidth={isHighlighted ? 2.2 : 1.15}
                    strokeOpacity={
                      isFilteredOut ? 0.12 : activeNodeId ? (isHighlighted ? 0.95 : 0.14) : 0.65
                    }
                    className="transition-all duration-150"
                  />
                );
              })}

              {/* Nodes */}
              {graph.nodes.map((node) => {
                const pos = layout.coords[node.id];
                if (!pos) return null;

                const isSelected = selectedNode?.id === node.id;
                const isInLineage = activeNodeId ? connected.nodeSet.has(node.id) : true;
                const isVisibleByFilter = visibleIdSet.has(node.id);
                const matchesPersona = node.personaTags.includes(activePersona);

                const strokeColor = isSelected
                  ? '#1D4ED8'
                  : isInLineage && activeNodeId
                    ? '#1D4ED8'
                    : node.matchCategory === 'New'
                      ? '#FCA5A5'
                      : node.matchCategory === 'Modified'
                        ? '#FCD34D'
                        : '#CBD5E1';

                const fillColor = isSelected
                  ? '#EFF6FF'
                  : node.matchCategory === 'New'
                    ? '#FEF2F2'
                    : '#FFFFFF';

                const tagGlyphColor =
                  node.matchCategory === 'Reused'
                    ? '#047857'
                    : node.matchCategory === 'Modified'
                      ? '#B45309'
                      : node.matchCategory === 'New'
                        ? '#B91C1C'
                        : '#64748B';

                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x - NODE_W / 2}, ${pos.y})`}
                    opacity={!isVisibleByFilter ? 0.2 : activeNodeId && !isInLineage ? 0.26 : 1}
                    onClick={() => setSelectedNodeId(node.id)}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer transition-opacity duration-150"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={NODE_W}
                      height={NODE_H}
                      rx={6}
                      ry={6}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={isSelected ? 1.8 : 1}
                    />
                    <text
                      x={10}
                      y={21}
                      className="fill-[#0F172A] text-[11px] font-semibold"
                    >
                      {node.label.length > 23 ? `${node.label.slice(0, 22)}…` : node.label}
                    </text>
                    <text
                      x={10}
                      y={38}
                      className="fill-[#64748B] text-[9.5px]"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {node.sublabel.length > 21 ? `${node.sublabel.slice(0, 20)}…` : node.sublabel}
                    </text>
                    {node.matchCategory ? (
                      <text
                        x={NODE_W - 10}
                        y={21}
                        textAnchor="end"
                        fill={tagGlyphColor}
                        className="text-[10px] font-semibold"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {matchTagSymbol(node.matchCategory)} {node.matchScore?.toFixed(2) ?? ''}
                      </text>
                    ) : matchesPersona ? (
                      <text
                        x={NODE_W - 10}
                        y={21}
                        textAnchor="end"
                        fill="#1D4ED8"
                        className="text-[9px] font-medium"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        M11 {node.citation.m11Section}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right-Hand Citation & Lineage Inspector */}
        <aside className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-5">
          {selectedNode ? (
            <div className="space-y-5">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <span className="font-mono font-medium text-[#0F172A]">{selectedNode.id}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedNode.nodeType}</span>
                  {selectedNode.matchCategory && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={`font-medium ${matchTagTextClass(selectedNode.matchCategory)}`}>
                        {matchTagSymbol(selectedNode.matchCategory)} {selectedNode.matchCategory}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="mt-2 text-base font-semibold text-[#0F172A]">{selectedNode.label}</h3>
                <p className="mt-1 text-xs text-[#475569]">{selectedNode.sublabel}</p>
              </div>

              {typeof selectedNode.matchScore === 'number' && (
                <div className="border-t border-[#E2E8F0] pt-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-[#475569]">Library Match Score</span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                      {selectedNode.matchScore.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                    <div
                      className={`h-full ${
                        selectedNode.matchCategory === 'Reused'
                          ? 'bg-[#047857]'
                          : selectedNode.matchCategory === 'Modified'
                            ? 'bg-[#B45309]'
                            : 'bg-[#B91C1C]'
                      }`}
                      style={{ width: `${Math.round(selectedNode.matchScore * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#64748B]">
                    Proposed cut-offs: Reused ≥ 0.85 · Modified 0.60–0.84 · New &lt; 0.60
                  </p>
                </div>
              )}

              {/* Exact Source Citation */}
              <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
                <div className="text-xs font-semibold text-[#0F172A]">Source Citation</div>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748B]">USDM Node</dt>
                    <dd className="font-mono text-[#0F172A]">{selectedNode.citation.usdmNodeId}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748B]">ICH M11</dt>
                    <dd className="font-mono text-[#0F172A]">§{selectedNode.citation.m11Section}</dd>
                  </div>
                </dl>
                <p className="pt-1 text-xs leading-relaxed text-[#334155]">
                  “{selectedNode.citation.excerpt}”
                </p>
                <div className="font-mono text-[10px] text-[#64748B] break-all">
                  {selectedNode.citation.usdmPath}
                </div>
              </div>

              {/* Metadata */}
              <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
                <div className="text-xs font-semibold text-[#0F172A]">Node Metadata</div>
                <dl className="space-y-1.5 text-xs">
                  {Object.entries(selectedNode.metadata).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[110px_1fr] gap-2">
                      <dt className="capitalize text-[#64748B]">{k.replace(/([A-Z])/g, ' $1')}</dt>
                      <dd className="font-mono text-[11px] text-[#0F172A] break-words">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Bidirectional Lineage Links */}
              <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
                <div className="text-xs font-semibold text-[#0F172A]">Bidirectional Lineage</div>
                {upstreamNodes.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#64748B]">Upstream ({upstreamNodes.length})</div>
                    <div className="flex flex-wrap gap-1.5">
                      {upstreamNodes.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setSelectedNodeId(u.id)}
                          className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#1D4ED8] hover:border-[#1D4ED8]"
                        >
                          {u.id}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {downstreamNodes.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#64748B]">Downstream ({downstreamNodes.length})</div>
                    <div className="flex flex-wrap gap-1.5">
                      {downstreamNodes.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setSelectedNodeId(d.id)}
                          className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#1D4ED8] hover:border-[#1D4ED8]"
                        >
                          {d.id}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-[#64748B]">
              Select any node in the graph to inspect its USDM v4 path, ICH M11 citation, and lineage links.
            </div>
          )}

          {selectedNode && (selectedNode.layer === 'activity' || selectedNode.layer === 'ecrf') && (
            <button
              type="button"
              onClick={() =>
                onJumpToReview(selectedNode.layer === 'activity' ? selectedNode.id : undefined)
              }
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-md border border-[#1D4ED8] bg-white px-4 py-2 text-xs font-medium text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF]"
            >
              Inspect in Review Queue
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </aside>
      </div>
    </div>
  );
};
