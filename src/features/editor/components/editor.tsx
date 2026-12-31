"use client";

import { createId } from "@paralleldrive/cuid2";
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  type Connection,
  Controls,
  type Edge,
  type EdgeChange,
  MiniMap,
  type Node,
  type NodeChange,
  ReactFlow,
  useReactFlow,
} from "@xyflow/react";
import { useAtomValue, useSetAtom, useStore } from "jotai";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ErrorView, LoadingView } from "@/components/entity-components";
import {
  isSubNodeOutputHandle,
  normalizeEdgeHandles,
  resolveAiSubConnection,
  SUB_NODE_OUTPUT,
} from "@/features/nodes/_shared/ai-graph";
import {
  isSubNodeType,
  subNodeKind,
} from "@/features/nodes/_shared/subnode-types";
import { PROVIDERS } from "@/features/nodes/ai/provider-meta";
import { nodeTypes } from "@/features/nodes/registry/node-types";
import { specByType } from "@/features/nodes/registry/specs";
import { useSuspenseWorkflow } from "@/features/workflows/hooks/use-workflows";
import { NodeType } from "@/generated/prisma";
import { useAddNode } from "../hooks/use-add-node";
import { snapshotCanvas } from "../lib/snapshot";
import {
  canvasRemoteSyncAtom,
  currentSnapshotAtom,
  editorAtom,
  editorDirtyAtom,
  savedSnapshotAtom,
} from "../store/atoms";
import { NODE_DRAG_MIME } from "./node-palette";

/** Avoid jotai + dirty-UI thrash on every React Flow drag frame. */
const SNAPSHOT_DEBOUNCE_MS = 160;

const SUB_EDGE_STYLE = { strokeDasharray: "5 4" } as const;

/** Rewrite legacy/wrong sub-node handles, then style agent edges. */
const prepareEdges = (nodes: Node[], edges: Edge[]): Edge[] => {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let changed = false;
  const normalized = edges.map((edge) => {
    const source = byId.get(edge.source);
    if (!isSubNodeType(source?.type)) {
      if (isSubNodeOutputHandle(edge.sourceHandle)) {
        changed = true;
        return { ...edge, animated: false, style: SUB_EDGE_STYLE };
      }
      return edge;
    }
    const next = normalizeEdgeHandles(
      source?.type,
      edge.sourceHandle,
      edge.targetHandle,
    );
    if (
      edge.sourceHandle === next.sourceHandle &&
      edge.targetHandle === next.targetHandle &&
      edge.animated === false &&
      edge.style === SUB_EDGE_STYLE
    ) {
      return edge;
    }
    changed = true;
    return {
      ...edge,
      sourceHandle: next.sourceHandle,
      targetHandle: next.targetHandle,
      animated: false,
      style: SUB_EDGE_STYLE,
    };
  });
  return changed ? normalized : edges;
};

const styleSubEdges = (edges: Edge[]): Edge[] => {
  let changed = false;
  const next = edges.map((edge) => {
    if (
      edge.sourceHandle !== SUB_NODE_OUTPUT &&
      !isSubNodeOutputHandle(edge.sourceHandle)
    ) {
      return edge;
    }
    if (edge.animated === false && edge.style === SUB_EDGE_STYLE) {
      return edge;
    }
    changed = true;
    return {
      ...edge,
      sourceHandle: SUB_NODE_OUTPUT,
      animated: false,
      style: SUB_EDGE_STYLE,
    };
  });
  return changed ? next : edges;
};

import "@xyflow/react/dist/style.css";

export const EditorLoading = () => <LoadingView message="Loading editor..." />;
export const EditorError = () => <ErrorView message="Error loading editor" />;

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export const Editor = ({ workflowId }: { workflowId: string }) => {
  const { data: workflow } = useSuspenseWorkflow(workflowId);
  const { resolvedTheme } = useTheme();
  const {
    screenToFlowPosition,
    getNodes,
    setNodes: setFlowNodes,
  } = useReactFlow();
  const addNode = useAddNode();

  const store = useStore();
  const setEditor = useSetAtom(editorAtom);
  const setCurrent = useSetAtom(currentSnapshotAtom);
  const setSaved = useSetAtom(savedSnapshotAtom);
  const remoteSync = useAtomValue(canvasRemoteSyncAtom);
  const lastHandledRemote = useRef(0);

  const [nodes, setNodes] = useState<Node[]>(workflow.nodes);
  const [edges, setEdges] = useState<Edge[]>(() =>
    prepareEdges(workflow.nodes, workflow.edges),
  );
  const appliedServerSnapshot = useRef(
    snapshotCanvas(
      workflow.nodes,
      prepareEdges(workflow.nodes, workflow.edges),
    ),
  );
  const snapshotTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const promptedServerSnapshot = useRef<string | null>(null);

  // Latest nodes/edges for callbacks that must stay referentially stable.
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;

  const applyServerCanvas = useCallback(
    (nextNodes: Node[], nextEdges: Edge[]) => {
      const styledEdges = prepareEdges(nextNodes, nextEdges);
      const nextSnapshot = snapshotCanvas(nextNodes, styledEdges);
      appliedServerSnapshot.current = nextSnapshot;
      promptedServerSnapshot.current = null;
      setNodes(nextNodes);
      setEdges(styledEdges);
      setSaved(nextSnapshot);
      setCurrent(nextSnapshot);
    },
    [setSaved, setCurrent],
  );

  // Seed the "saved" snapshot once from the server copy.
  // biome-ignore lint/correctness/useExhaustiveDependencies: initial load only
  useEffect(() => {
    const initialEdges = prepareEdges(workflow.nodes, workflow.edges);
    const initial = snapshotCanvas(workflow.nodes, initialEdges);
    setSaved(initial);
    setCurrent(initial);
  }, []);

  // AI assistant wrote the DB — apply immediately, then catch up when refetch lands.
  useEffect(() => {
    if (remoteSync === 0) return;
    const serverEdges = prepareEdges(workflow.nodes, workflow.edges);
    const serverSnapshot = snapshotCanvas(workflow.nodes, serverEdges);

    if (remoteSync > lastHandledRemote.current) {
      applyServerCanvas(workflow.nodes, workflow.edges);
      lastHandledRemote.current = remoteSync;
      return;
    }

    if (
      remoteSync === lastHandledRemote.current &&
      serverSnapshot !== appliedServerSnapshot.current
    ) {
      applyServerCanvas(workflow.nodes, workflow.edges);
    }
  }, [remoteSync, workflow.nodes, workflow.edges, applyServerCanvas]);

  // Keep the canvas in sync when the DB changes without an explicit AI sync signal.
  // Read dirty via store.get — do NOT subscribe here or every drag re-renders React Flow.
  useEffect(() => {
    const serverEdges = prepareEdges(workflow.nodes, workflow.edges);
    const serverSnapshot = snapshotCanvas(workflow.nodes, serverEdges);
    if (serverSnapshot === appliedServerSnapshot.current) return;

    if (!store.get(editorDirtyAtom)) {
      applyServerCanvas(workflow.nodes, workflow.edges);
      return;
    }

    if (promptedServerSnapshot.current === serverSnapshot) return;
    promptedServerSnapshot.current = serverSnapshot;

    toast.message("Workflow updated on the server", {
      id: "workflow-server-sync",
      description:
        "You have unsaved local edits. Reload to take the server version?",
      action: {
        label: "Reload",
        onClick: () => applyServerCanvas(workflow.nodes, workflow.edges),
      },
      duration: 12_000,
    });
  }, [workflow.nodes, workflow.edges, applyServerCanvas, store]);

  // Debounce the dirty-check snapshot. Runs on every canvas change but only
  // schedules a timer — the JSON serialisation happens once editing settles.
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional — re-arm on every canvas change
  useEffect(() => {
    if (snapshotTimer.current) clearTimeout(snapshotTimer.current);
    snapshotTimer.current = setTimeout(() => {
      setCurrent(snapshotCanvas(nodesRef.current, edgesRef.current));
      snapshotTimer.current = null;
    }, SNAPSHOT_DEBOUNCE_MS);
    return () => {
      if (snapshotTimer.current) clearTimeout(snapshotTimer.current);
    };
  }, [nodes, edges, setCurrent]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((current) => applyNodeChanges(changes, current));
  }, []);
  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setEdges((current) => styleSubEdges(applyEdgeChanges(changes, current)));
  }, []);

  const onConnect = useCallback((params: Connection) => {
    const nodes = nodesRef.current;
    const edges = edgesRef.current;
    const source = nodes.find((node) => node.id === params.source);
    const target = nodes.find((node) => node.id === params.target);
    const targetSpec = specByType.get(target?.type as NodeType);
    const resolved = resolveAiSubConnection({
      sourceType: source?.type,
      targetInputs: targetSpec?.inputs,
      sourceHandle: params.sourceHandle,
      targetHandle: params.targetHandle,
      isOccupied: (handle) =>
        edges.some(
          (edge) =>
            edge.target === params.target && edge.targetHandle === handle,
        ),
    });
    if (!resolved) return;
    setEdges((current) =>
      styleSubEdges(
        addEdge(
          {
            ...params,
            sourceHandle: resolved.sourceHandle,
            targetHandle: resolved.targetHandle,
          },
          current,
        ),
      ),
    );
  }, []);

  // Main-flow edges may not loop back or feed a trigger. Sub-node edges must match the handle type.
  const isValidConnection = useCallback((connection: Connection | Edge) => {
    if (connection.source === connection.target) return false;
    const nodes = nodesRef.current;
    const edges = edgesRef.current;
    const source = nodes.find((node) => node.id === connection.source);
    const target = nodes.find((node) => node.id === connection.target);
    const targetSpec = specByType.get(target?.type as NodeType);
    const edgeId = "id" in connection ? connection.id : undefined;

    const resolved = resolveAiSubConnection({
      sourceType: source?.type,
      targetInputs: targetSpec?.inputs,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
      isOccupied: (handle) =>
        edges.some(
          (edge) =>
            edge.target === connection.target &&
            edge.targetHandle === handle &&
            edge.id !== edgeId,
        ),
    });
    if (!resolved) return false;

    if (subNodeKind(source?.type)) return true;
    if (isSubNodeType(target?.type)) return false;
    return targetSpec?.kind === "action";
  }, []);

  const onConnectEnd = useCallback(
    (
      _event: MouseEvent | TouchEvent,
      connectionState: {
        isValid: boolean | null;
        fromNode: Node | null;
        toNode: Node | null;
      },
    ) => {
      if (connectionState.isValid) return;
      const from = connectionState.fromNode;
      const to = connectionState.toNode;
      if (!from || !to) return;
      const provider = PROVIDERS.find((p) => p.actionNode === from.type);
      if (
        provider &&
        (to.type === NodeType.AI_AGENT || to.type === NodeType.KNOWLEDGE_QA)
      ) {
        toast.error(
          `Use “${provider.label} Chat Model” from Agent parts for the Model input — not the ${provider.label} text action.`,
        );
      }
    },
    [],
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    if (event.dataTransfer.types.includes(NODE_DRAG_MIME)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    }
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      const type = event.dataTransfer.getData(NODE_DRAG_MIME) as NodeType;
      if (!type) return;
      event.preventDefault();
      addNode(
        type,
        screenToFlowPosition({ x: event.clientX, y: event.clientY }),
      );
    },
    [addNode, screenToFlowPosition],
  );

  // Ctrl/Cmd+D duplicates the selected nodes.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "d" ||
        isTypingTarget(event.target)
      )
        return;
      const selected = getNodes().filter(
        (node) => node.selected && node.type !== NodeType.INITIAL,
      );
      if (!selected.length) return;
      event.preventDefault();
      const copies = selected
        .filter((node) => !specByType.get(node.type as NodeType)?.unique)
        .map((node) => ({
          ...node,
          id: createId(),
          position: { x: node.position.x + 40, y: node.position.y + 40 },
          selected: true,
          data: structuredClone(node.data),
        }));
      setFlowNodes((current) => [
        ...current.map((node) => ({ ...node, selected: false })),
        ...copies,
      ]);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [getNodes, setFlowNodes]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: drop target for nodes dragged from the palette
    <div className="absolute inset-0" onDragOver={onDragOver} onDrop={onDrop}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectEnd={onConnectEnd}
        nodeTypes={nodeTypes}
        isValidConnection={isValidConnection}
        onInit={(instance) => {
          setEditor(instance);
          // Fit once the palette/sidebar layout has settled so every node is visible.
          setTimeout(() => instance.fitView({ padding: 0.2, maxZoom: 1 }), 150);
        }}
        colorMode={resolvedTheme === "dark" ? "dark" : "light"}
        deleteKeyCode={["Backspace", "Delete"]}
        selectionKeyCode="Shift"
        multiSelectionKeyCode={["Meta", "Control"]}
        snapGrid={[10, 10]}
        snapToGrid
        minZoom={0.2}
        maxZoom={2}
        panOnDrag
        panOnScroll={false}
        zoomOnScroll
        zoomOnPinch
        zoomOnDoubleClick={false}
        selectNodesOnDrag={false}
        nodeDragThreshold={1}
        elevateNodesOnSelect={false}
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.4}
          color="var(--border)"
        />
        {/* Zoom in / out / fit only: no scrollbars, the canvas is moved by dragging. */}
        <Controls
          showInteractive={false}
          position="bottom-left"
          className="!m-3 !rounded-lg !border !bg-card !shadow-sm"
        />
        <MiniMap
          pannable
          zoomable
          position="bottom-right"
          bgColor="var(--card)"
          nodeColor="var(--muted-foreground)"
          nodeStrokeColor="var(--border)"
          nodeBorderRadius={3}
          maskColor="color-mix(in oklab, var(--background) 65%, transparent)"
          className="!m-3 overflow-hidden rounded-lg border shadow-sm"
        />
      </ReactFlow>
    </div>
  );
};
