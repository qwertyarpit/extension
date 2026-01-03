import { useEffect, useState, useCallback, useRef } from 'react';
import {
  ReactFlow, Background, Controls, useNodesState, useEdgesState,
  Position, type Node, type Edge, Panel, BackgroundVariant,
  StepEdge
} from '@xyflow/react';
import dagre from 'dagre';
import '@xyflow/react/dist/style.css';
import { FolderNode, FileNode, FileClusterNode, CloseClusterNode } from './nodes/CustomNodes';
import { Autocomplete } from './components/Autocomplete';

const nodeTypes = { folder: FolderNode, file: FileNode, fileCluster: FileClusterNode, closeCluster: CloseClusterNode };
const edgeTypes = { step: StepEdge };
const vscode = (window as any).acquireVsCodeApi();

// --- HELPER: PATH FINDING ---
// --- HELPER: DIRECTED PATH FINDING (Subtree) ---
const findPathBetweenNodes = (nodeAId: string, nodeBId: string, edges: Edge[]) => {
  const adj: Record<string, string[]> = {};
  edges.forEach(e => {
    // ONLY Follow Source -> Target (Downward)
    if (!adj[e.source]) adj[e.source] = [];
    adj[e.source].push(e.target);
  });
  const queue = [[nodeAId]];
  const visited = new Set([nodeAId]);
  while (queue.length > 0) {
    const path = queue.shift()!;
    const node = path[path.length - 1];
    if (node === nodeBId) return path;
    if (adj[node]) {
      for (const neighbor of adj[node]) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push([...path, neighbor]);
        }
      }
    }
  }
  return [];
};

// --- CUSTOM COMPONENTS ---
const CustomSelect = ({ label, value, options, onChange }: any) => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as HTMLElement)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);
  return (
    <div className="row">
      <span className="label" style={{ width: '50px' }}>{label}</span>
      <div className="custom-select-container" ref={ref}>
        <div className="custom-select-trigger" onClick={() => setIsOpen(!isOpen)}>
          <span>{options.find((o: any) => o.value === value)?.label || value}</span>
          <span style={{ fontSize: '10px', opacity: 0.5 }}>▼</span>
        </div>
        {isOpen && (
          <div className="custom-select-options">
            {options.map((opt: any) => (
              <div key={opt.value} className={`custom-option ${opt.value === value ? 'selected' : ''}`} onClick={() => { onChange(opt.value); setIsOpen(false); }}>
                {opt.label}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const ColorOrb = ({ color, onChange }: any) => (
  <div className="color-swatch" style={{ background: color }}>
    <input type="color" className="color-native" value={color} onChange={(e) => onChange(e.target.value)} />
  </div>
);

// --- LAYOUT ENGINE ---
const getLayoutedElements = (allNodes: Node[], allEdges: Edge[], direction = 'TB') => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: direction });

  const isHorizontal = direction === 'LR';
  const visibleNodes = allNodes.filter(n => !n.hidden);
  const visibleNodeIds = new Set(visibleNodes.map(n => n.id));

  visibleNodes.forEach((node) => {
    let width = 120;
    let height = 100;
    if (node.type === 'fileCluster') { width = 100; height = 40; }
    if (node.type === 'closeCluster') { width = 100; height = 40; }
    dagreGraph.setNode(node.id, { width, height });
  });

  // Sort edges to influence Dagre's left-to-right order
  // We want Files/Clusters to appear "first" (left/top) so they don't jump to the end.
  const sortedEdges = [...allEdges].sort((a, b) => {
    const nodeA = allNodes.find(n => n.id === a.target);
    const nodeB = allNodes.find(n => n.id === b.target);
    const typeA = nodeA?.type || '';
    const typeB = nodeB?.type || '';

    // Order: closeCluster < fileCluster < file < folder
    const score = (t: string) => {
      if (t === 'closeCluster') return 1;
      if (t === 'fileCluster') return 2;
      if (t === 'file') return 3;
      if (t === 'folder') return 4;
      return 5;
    };
    return score(typeA) - score(typeB);
  });

  sortedEdges.forEach((edge) => {
    if (visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target) && !edge.hidden) {
      dagreGraph.setEdge(edge.source, edge.target);
    }
  });

  dagre.layout(dagreGraph);

  const layoutedNodes = allNodes.map((node) => {
    if (node.hidden) return node;
    const nodeWithPosition = dagreGraph.node(node.id);
    if (!nodeWithPosition) return node;
    return {
      ...node,
      targetPosition: isHorizontal ? Position.Left : Position.Top,
      sourcePosition: isHorizontal ? Position.Right : Position.Bottom,
      position: {
        x: nodeWithPosition.x - (node.type === 'fileCluster' || node.type === 'closeCluster' ? 50 : 60),
        y: nodeWithPosition.y - (node.type === 'fileCluster' || node.type === 'closeCluster' ? 45 : 50),
      },
    };
  });

  // Force Step Edges
  const layoutedEdges = allEdges.map(edge => ({ ...edge, type: 'step' }));
  return { nodes: layoutedNodes, edges: layoutedEdges };
};

export default function App() {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  // Customization
  const [folderShape, setFolderShape] = useState('square');
  const [folderSize, setFolderSize] = useState('medium');
  const [folderColor, setFolderColor] = useState('#FFD700');
  const [folderTextColor, setFolderTextColor] = useState('#000000');
  const [fileShape, setFileShape] = useState('circle');
  const [fileSize, setFileSize] = useState('medium');
  const [fileColor, setFileColor] = useState('#ADD8E6');
  const [fileTextColor, setFileTextColor] = useState('#000000');
  const [edgeAnim, setEdgeAnim] = useState(true);
  const [layoutDirection, setLayoutDirection] = useState('TB');
  const [searchQuery, setSearchQuery] = useState('');
  const [bgType, setBgType] = useState<string>('dots');
  const [bgGap, setBgGap] = useState(20);
  const [bgColor, setBgColor] = useState('#555555');

  // UI State
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; node: Node } | null>(null);
  const [modal, setModal] = useState<{ type: 'rename' | 'newFile' | 'newFolder', node: Node } | null>(null);
  const [subtreeModal, setSubtreeModal] = useState<Node | null>(null);
  const [isPathOpen, setIsPathOpen] = useState(false);
  const [modalInput, setModalInput] = useState('');

  // Path Finder State
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [destId, setDestId] = useState<string | null>(null);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data.command === 'loadGraph') {
        const { nodes: rawNodes, edges: rawEdges } = event.data.data;
        const fixedEdges = rawEdges.map((e: any) => ({ ...e, type: 'step', animated: edgeAnim }));

        // --- APPLY SMART EXPANSION LOGIC TO INITIAL DATA ---
        // 1. Identify all folders
        // 2. For each folder, check if it has subfolders using the raw edges
        // 3. If it has subfolders (mixed/nested), HIDE its file cluster (if exists)
        // 4. If it has NO subfolders (leaf folder), SHOW its file cluster (if exists)
        // 5. Ensure root levels respect this default

        const smartNodes = rawNodes.map((n: Node) => {
          if (n.type === 'fileCluster') {
            const parentId = n.data.parentId as string;
            // Find parent node to check if it should be visible at all (e.g. root or level 1)
            // But strict smart logic: Is parent a "mixed" folder?
            const parentHasSubfolders = fixedEdges.some((e: Edge) =>
              e.source === parentId &&
              rawNodes.find((rn: Node) => rn.id === e.target && rn.type === 'folder')
            );

            if (parentHasSubfolders) {
              // Mixed folder: Default to HIDDEN cluster
              return { ...n, hidden: true };
            } else {
              // Leaf folder (files only): Show cluster if parent is visible
              // We rely on the backend's 'hidden' flag for general tree depth visibility,
              // but we FORCE show if it was hidden purely due to not being "expanded" yet?
              // Actually, trusting backend 'hidden' for depth is safer, EXCEPT for the cluster visibility toggle.
              // If backend sent it as hidden because depth > 1, we keep it hidden.
              // If backend sent it as visible (depth <= 1), we keep it visible.
              // So effectively, we only force HIDDEN for mixed folders here.
              // The backend might have sent mixed-folder clusters as visible.
              return n;
            }
          }
          return n;
        });

        const layout = getLayoutedElements(smartNodes, fixedEdges, layoutDirection);
        setNodes(layout.nodes.map(n => ({
          ...n,
          data: { ...n.data, shape: n.type === 'folder' ? folderShape : fileShape, color: n.type === 'folder' ? folderColor : fileColor, textColor: n.type === 'folder' ? folderTextColor : fileTextColor, size: n.type === 'folder' ? folderSize : fileSize, isMatch: false }
        })));
        setEdges(layout.edges);
      }
    };
    window.addEventListener('message', handleMessage);
    vscode.postMessage({ command: 'requestInitialData' });
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (nodes.length > 0) {
      const layout = getLayoutedElements(nodes, edges, layoutDirection);
      setNodes([...layout.nodes]);
      setEdges([...layout.edges]);
    }
  }, [layoutDirection]);

  // Update Styles
  useEffect(() => {
    setNodes((nds) => nds.map((node) => {
      const label = (node.data.label as string || '').toLowerCase();
      const query = searchQuery.toLowerCase();
      const isMatch = query.length > 0 && label.includes(query);
      return {
        ...node,
        data: { ...node.data, shape: node.type === 'folder' ? folderShape : fileShape, color: node.type === 'folder' ? folderColor : fileColor, textColor: node.type === 'folder' ? folderTextColor : fileTextColor, size: node.type === 'folder' ? folderSize : fileSize, isMatch: isMatch }
      };
    })
    );
  }, [folderShape, fileShape, folderColor, fileColor, folderTextColor, fileTextColor, folderSize, fileSize, searchQuery, setNodes]);

  useEffect(() => { setEdges((eds) => eds.map((e) => ({ ...e, animated: edgeAnim, type: 'step' }))); }, [edgeAnim, setEdges]);

  // --- ACTIONS ---
  const handleFindPath = () => {
    if (!sourceId || !destId) return;
    const pathIds = findPathBetweenNodes(sourceId, destId, edges);

    if (pathIds.length === 0) {
      vscode.postMessage({ command: 'showError', message: 'No subtree found (Path must be downward: Source -> Dest)' });
      return;
    }

    const newNodes = nodes.map(n => {
      const isPath = pathIds.includes(n.id);
      return isPath
        ? { ...n, hidden: false, style: { ...n.style, opacity: 1, filter: 'drop-shadow(0 0 8px #a855f7)' }, data: { ...n.data, isMatch: true } }
        : { ...n, style: { ...n.style, opacity: 0.2 }, data: { ...n.data, isMatch: false } };
    });

    const newEdges = edges.map(e => {
      const isPath = pathIds.includes(e.source) && pathIds.includes(e.target);
      return { ...e, hidden: !isPath && e.hidden, style: isPath ? { stroke: '#a855f7', strokeWidth: 3, opacity: 1 } : { opacity: 0.1 }, animated: isPath };
    });

    const layout = getLayoutedElements(newNodes, newEdges, layoutDirection);
    setNodes(layout.nodes);
    setEdges(layout.edges);
    setIsPathOpen(false); // Close modal on success
  };

  const clearPath = () => {
    const resetNodes = nodes.map(n => ({ ...n, style: { ...n.style, opacity: 1, filter: 'none' }, data: { ...n.data, isMatch: false } }));
    const resetEdges = edges.map(e => ({ ...e, style: {}, animated: edgeAnim }));
    // Re-layout not strictly needed if we just reset styles, but good to be safe if expand/collapse happened
    // Actually just styles:
    setNodes(resetNodes);
    setEdges(resetEdges);
    setSourceId(null);
    setDestId(null);
  };

  const getSubtreeData = (rootNode: Node) => {
    const descendants = new Set([rootNode.id]);
    const stack = [rootNode.id];
    while (stack.length > 0) {
      const current = stack.pop()!;
      const children = edges.filter(e => e.source === current).map(e => e.target);
      children.forEach(c => { descendants.add(c); stack.push(c); });
    }
    const subNodes = nodes.filter(n => descendants.has(n.id)).map(n => ({ ...n, hidden: false, position: { x: 0, y: 0 } }));
    const subEdges = edges.filter(e => descendants.has(e.source) && descendants.has(e.target)).map(e => ({ ...e, hidden: false, type: 'step' }));
    return getLayoutedElements(subNodes, subEdges, 'TB');
  };

  const onNodeDoubleClick = useCallback((_e: React.MouseEvent, node: Node) => { if (node.type === 'file') vscode.postMessage({ command: 'openFile', path: node.id }); }, []);

  // --- MAIN CLICK LOGIC ---
  const onNodeClick = useCallback((e: React.MouseEvent, node: Node) => {
    setMenu(null);
    let newNodes = [...nodes];
    let newEdges = [...edges];
    let needsLayout = false;

    if (node.type === 'fileCluster') {
      const parentId = node.data.parentId as string;
      const clusterId = node.id;
      const closeBtnId = `${clusterId}_close`;
      const fileEdges = edges.filter(edge => edge.source === parentId && nodes.find(n => n.id === edge.target)?.type === 'file');
      const fileNodeIds = fileEdges.map(edge => edge.target);

      newNodes = newNodes.map(n => {
        if (n.id === clusterId) return { ...n, hidden: true };
        if (fileNodeIds.includes(n.id)) return { ...n, hidden: false };
        return n;
      });

      const closeBtnExists = newNodes.find(n => n.id === closeBtnId);
      if (!closeBtnExists) {
        newNodes.push({ id: closeBtnId, type: 'closeCluster', data: { clusterId, parentId, fileIds: fileNodeIds }, position: { x: 0, y: 0 }, hidden: false, zIndex: 10 });
      } else {
        newNodes = newNodes.map(n => n.id === closeBtnId ? { ...n, hidden: false } : n);
      }

      newEdges = newEdges.map(edge => {
        if (edge.target === clusterId) return { ...edge, hidden: true };
        if (fileNodeIds.includes(edge.target) && edge.source === parentId) return { ...edge, hidden: true };
        return edge;
      });

      if (!newEdges.find(e => e.source === parentId && e.target === closeBtnId)) {
        newEdges.push({ id: `e-${parentId}-${closeBtnId}`, source: parentId, target: closeBtnId, type: 'step', animated: true });
      } else {
        newEdges = newEdges.map(e => (e.source === parentId && e.target === closeBtnId) ? { ...e, hidden: false } : e);
      }

      fileNodeIds.forEach(fileId => {
        const edgeId = `e-${closeBtnId}-${fileId}`;
        if (!newEdges.find(e => e.id === edgeId)) {
          newEdges.push({ id: edgeId, source: closeBtnId, target: fileId, type: 'step', animated: false });
        } else {
          newEdges = newEdges.map(e => e.id === edgeId ? { ...e, hidden: false } : e);
        }
      });
      needsLayout = true;
    }
    else if (node.type === 'closeCluster') {
      const clusterId = node.data.clusterId as string;
      const fileNodeIds = node.data.fileIds as string[];
      newNodes = newNodes.map(n => {
        if (n.id === clusterId) return { ...n, hidden: false };
        if (n.id === node.id) return { ...n, hidden: true };
        if (fileNodeIds.includes(n.id)) return { ...n, hidden: true };
        return n;
      });
      newEdges = newEdges.map(edge => {
        if (edge.target === clusterId) return { ...edge, hidden: false };
        if (edge.target === node.id) return { ...edge, hidden: true };
        if (edge.source === node.id) return { ...edge, hidden: true };
        return edge;
      });
      needsLayout = true;
    }
    else if (node.type === 'folder') {
      const getImmediateChildren = (pid: string, eds: Edge[]) => eds.filter(e => e.source === pid).map(e => e.target);
      const getAllDescendants = (pid: string, eds: Edge[]): string[] => {
        const children = eds.filter(e => e.source === pid).map(e => e.target);
        let descendants = [...children];
        children.forEach(childId => descendants = [...descendants, ...getAllDescendants(childId, eds)]);
        return descendants;
      };
      const immediateChildren = getImmediateChildren(node.id, edges);
      const allDescendants = getAllDescendants(node.id, edges);

      if (immediateChildren.length > 0) {
        const isAnyChildVisible = immediateChildren.some(childId => {
          const childNode = nodes.find(n => n.id === childId);
          return childNode && !childNode.hidden && childNode.type !== 'closeCluster';
        });
        const isExpanding = !isAnyChildVisible;
        const hasClusterChild = immediateChildren.some(childId => nodes.find(n => n.id === childId)?.type === 'fileCluster');

        // --- SMART EXPANSION LOGIC ---
        // Identify "Smart Clusters" to auto-show (Lookahead)
        // If a child is a folder AND has no subfolders, show its cluster immediately.
        const smartClusters: string[] = [];
        if (isExpanding) {
          immediateChildren.forEach(childId => {
            const childNode = nodes.find(n => n.id === childId);
            if (childNode && childNode.type === 'folder') {
              const childHasSubFolders = edges.some(e =>
                e.source === childId &&
                nodes.find(n => n.id === e.target && n.type === 'folder')
              );
              if (!childHasSubFolders) {
                const clusterId = `${childId}__cluster`;
                if (nodes.find(n => n.id === clusterId)) {
                  smartClusters.push(clusterId);
                }
              }
            }
          });
        }

        newNodes = newNodes.map((n) => {
          if (isExpanding) {
            // 1. Show Immediate Children
            if (immediateChildren.includes(n.id)) {
              if (hasClusterChild && n.type === 'file') return { ...n, hidden: true };
              if (!hasClusterChild && n.type === 'file') return { ...n, hidden: false };
              if (n.type === 'closeCluster') return { ...n, hidden: true };
              return { ...n, hidden: false };
            }
            // 2. Show Smart Clusters
            if (smartClusters.includes(n.id)) {
              return { ...n, hidden: false };
            }
          } else {
            // Collapse: Hide all descendants
            if (allDescendants.includes(n.id)) return { ...n, hidden: true };
          }
          return n;
        });

        newEdges = newEdges.map((e) => {
          if (isExpanding) {
            // 1. Reveal Edge: Parent -> Child
            if (e.source === node.id && immediateChildren.includes(e.target)) {
              const targetNode = nodes.find(n => n.id === e.target);
              if (targetNode?.type === 'closeCluster') return { ...e, hidden: true };
              if (targetNode?.type === 'file') return { ...e, hidden: hasClusterChild };
              return { ...e, hidden: false };
            }
            // 2. Reveal Edge: Child -> Smart Cluster
            if (immediateChildren.includes(e.source) && smartClusters.includes(e.target)) {
              return { ...e, hidden: false };
            }
            // 3. Fix: Ensure edges from Smart Cluster -> Files remain hidden (default)
            // (They should be hidden until the user clicks the cluster, dealt with by initial state)
          }
          if (!isExpanding && (allDescendants.includes(e.source) || allDescendants.includes(e.target))) {
            return { ...e, hidden: true };
          }
          return e;
        });
        needsLayout = true;
      }
    }

    if (needsLayout) {
      const layout = getLayoutedElements(newNodes, newEdges, layoutDirection);
      setNodes(layout.nodes);
      setEdges(layout.edges);
    }
  }, [nodes, edges, layoutDirection]);

  const onNodeContextMenu = useCallback((event: React.MouseEvent, node: Node) => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY, node: node }); }, []);
  const handleModalSubmit = () => {
    if (!modal || !modalInput) return;
    if (modal.type === 'rename') vscode.postMessage({ command: 'rename', path: modal.node.id, newName: modalInput });
    if (modal.type === 'newFile') vscode.postMessage({ command: 'createFile', parentPath: modal.node.id, fileName: modalInput });
    if (modal.type === 'newFolder') vscode.postMessage({ command: 'createFolder', parentPath: modal.node.id, folderName: modalInput });
    setModal(null); setModalInput('');
  };

  const shapeOpts = [{ label: 'Square', value: 'square' }, { label: 'Round', value: 'round' }, { label: 'Circle', value: 'circle' }];
  const sizeOpts = [{ label: 'Small', value: 'small' }, { label: 'Medium', value: 'medium' }, { label: 'Large', value: 'large' }];
  const bgOpts = [{ label: 'Dots', value: 'dots' }, { label: 'Lines', value: 'lines' }, { label: 'Cross', value: 'cross' }, { label: '✨ Animated', value: 'animated' }];
  const layoutOpts = [{ label: 'Vertical', value: 'TB' }, { label: 'Horizontal', value: 'LR' }];
  const autocompleteOptions = nodes
    .filter(n => n.type === 'folder' || n.type === 'file') // Only show Folders and Files
    .map(n => ({
      id: n.id,
      label: n.data.label as string,
      path: n.id,
      type: n.type // Pass type so we can show icon in dropdown
    }));

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      <ReactFlow
        nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
        onNodeDoubleClick={onNodeDoubleClick} onNodeClick={onNodeClick}
        onPaneClick={() => setMenu(null)} onNodeContextMenu={onNodeContextMenu}
        fitView transitionDuration={400}
        defaultEdgeOptions={{ type: 'step', animated: edgeAnim }}
      >
        {bgType === 'animated' ? (
          <div className="animated-bg"><div className="wave"></div><div className="wave"></div><div className="wave"></div></div>
        ) : (
          <Background variant={bgType as BackgroundVariant} gap={bgGap} color={bgColor} size={1} />
        )}
        <Controls />

        <Panel position="top-right" style={{ marginRight: '20px', marginTop: '20px' }}>
          <div className="glass-panel" style={{ height: isPanelOpen ? 'auto' : '60px', width: isPanelOpen ? '280px' : '60px', maxHeight: '85vh', overflowY: isPanelOpen ? 'auto' : 'hidden', overflowX: 'hidden', transition: 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)', background: isPanelOpen ? 'var(--bg-panel)' : 'transparent', border: isPanelOpen ? '1px solid var(--border-subtle)' : 'none', boxShadow: isPanelOpen ? '0 24px 48px -12px rgba(0, 0, 0, 0.5)' : 'none', backdropFilter: isPanelOpen ? 'blur(20px) saturate(180%)' : 'none', WebkitBackdropFilter: isPanelOpen ? 'blur(20px) saturate(180%)' : 'none' }}>

            <div style={{ padding: '12px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px' }}>
              <button
                onClick={() => setIsPathOpen(true)}
                title="Open Path Finder"
                style={{
                  background: 'rgba(168, 85, 247, 0.2)',
                  border: '1px solid rgba(168, 85, 247, 0.4)',
                  borderRadius: '8px',
                  color: '#d8b4fe',
                  fontWeight: '600',
                  padding: '6px 12px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'background 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(168, 85, 247, 0.4)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(168, 85, 247, 0.2)'}
              >
                <span style={{ fontSize: '14px' }}>⚡</span> Path
              </button>
              <div className={`hamburger ${isPanelOpen ? 'is-active' : ''}`} onClick={() => setIsPanelOpen(!isPanelOpen)} title="Toggle Settings" style={{ zIndex: 100 }}>
                <div className="hamburger__container"><div className="hamburger__inner"></div><div className="hamburger__hidden"></div></div>
              </div>
            </div>

            <div className="panel-body" style={{ opacity: isPanelOpen ? 1 : 0, pointerEvents: isPanelOpen ? 'all' : 'none', transition: 'opacity 0.2s', padding: '0 16px 16px 16px', marginTop: '-10px' }}>



              {/* SUBTREE FINDER TRIGGER */}
              <button
                onClick={() => setIsPathOpen(true)}
                style={{ width: '100%', marginBottom: '16px', padding: '10px', background: 'rgba(168, 85, 247, 0.15)', border: '1px solid rgba(168, 85, 247, 0.3)', borderRadius: '6px', color: '#d8b4fe', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                Subtree
              </button>
              {/* SEARCH */}
              <div className="search-wrapper" style={{ marginBottom: '10px' }}>
                <span className="search-icon">🔍</span>
                <input className="search-box" placeholder="Search files..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
              </div>

              {/* CONTROLS */}
              <div className="control-group">
                <div className="group-label">Folders</div>
                <CustomSelect label="Shape" value={folderShape} options={shapeOpts} onChange={setFolderShape} />
                <CustomSelect label="Size" value={folderSize} options={sizeOpts} onChange={setFolderSize} />
                <div className="row">
                  <span className="label" style={{ width: '50px' }}>Colors</span>
                  <div className="row" style={{ flex: 1, justifyContent: 'flex-start' }}><ColorOrb color={folderColor} onChange={setFolderColor} /><ColorOrb color={folderTextColor} onChange={setFolderTextColor} /></div>
                </div>
              </div>

              <div className="control-group">
                <div className="group-label">Files</div>
                <CustomSelect label="Shape" value={fileShape} options={shapeOpts} onChange={setFileShape} />
                <CustomSelect label="Size" value={fileSize} options={sizeOpts} onChange={setFileSize} />
                <div className="row">
                  <span className="label" style={{ width: '50px' }}>Colors</span>
                  <div className="row" style={{ flex: 1, justifyContent: 'flex-start' }}><ColorOrb color={fileColor} onChange={setFileColor} /><ColorOrb color={fileTextColor} onChange={setFileTextColor} /></div>
                </div>
              </div>

              <div className="control-group">
                <div className="group-label">View</div>
                <CustomSelect label="Layout" value={layoutDirection} options={layoutOpts} onChange={setLayoutDirection} />
                <CustomSelect label="Grid" value={bgType} options={bgOpts} onChange={setBgType} />
                {bgType !== 'animated' && (
                  <>
                    <div className="row">
                      <span className="label" style={{ width: '50px' }}>Color</span><div style={{ flex: 1, display: 'flex', justifyContent: 'flex-start' }}><ColorOrb color={bgColor} onChange={setBgColor} /></div>
                    </div>
                    <div className="row">
                      <span className="label" style={{ width: '50px' }}>Gap</span><input type="range" className="range-input" min="10" max="100" value={bgGap} onChange={(e) => setBgGap(parseInt(e.target.value))} />
                    </div>
                  </>
                )}
                <div className="row" style={{ marginTop: '8px' }}>
                  <span className="label">Animated Lines</span>
                  <label className="switch"><input type="checkbox" checked={edgeAnim} onChange={(e) => setEdgeAnim(e.target.checked)} /><span className="slider"></span></label>
                </div>
              </div>
            </div>
          </div>
        </Panel>

        {menu && (
          <div className="context-menu" style={{ position: 'absolute', top: menu.y, left: menu.x, zIndex: 9999 }}>
            <button className="ctx-btn" onClick={() => { setModal({ type: 'rename', node: menu.node }); setModalInput(menu.node.data.label as string); setMenu(null); }}>✏️ Rename</button>
            <button className="ctx-btn danger" onClick={() => { vscode.postMessage({ command: 'triggerDelete', path: menu.node.id }); setMenu(null); }}>🗑️ Delete</button>
            {menu.node.type === 'folder' && (
              <>
                <div style={{ height: '1px', background: 'rgba(255,255,255,0.1)', margin: '4px 0' }}></div>
                <button className="ctx-btn" onClick={() => { setModal({ type: 'newFile', node: menu.node }); setModalInput(''); setMenu(null); }}>📄 New File</button>
                <button className="ctx-btn" onClick={() => { setModal({ type: 'newFolder', node: menu.node }); setModalInput(''); setMenu(null); }}>📂 New Folder</button>
                <div style={{ height: '1px', background: 'rgba(255,255,255,0.1)', margin: '4px 0' }}></div>
                <button className="ctx-btn" onClick={() => { setSubtreeModal(menu.node); setMenu(null); }}>🌳 View Subtree</button>
              </>
            )}
            {menu.node.type !== 'folder' && (
              <button className="ctx-btn" onClick={() => { setSubtreeModal(menu.node); setMenu(null); }}>🌳 View Subtree</button>
            )}
          </div>
        )}
      </ReactFlow>

      {/* FLOATING ACTION BUTTONS (When Path Found) */}
      {sourceId && destId && !isPathOpen && (
        <div style={{ position: 'absolute', bottom: '30px', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: '12px', zIndex: 1000 }}>
          <button
            onClick={() => { const node = nodes.find(n => n.id === sourceId); if (node) setSubtreeModal(node); }}
            style={{ padding: '10px 20px', background: '#a855f7', color: 'white', border: 'none', borderRadius: '24px', fontWeight: 'bold', boxShadow: '0 4px 12px rgba(168, 85, 247, 0.4)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            Open Subtree
          </button>
          <button
            onClick={clearPath}
            title="Clear Path"
            style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#333', color: 'white', border: '1px solid #555', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}
          >
            ✕
          </button>
        </div>
      )}

      {/* RENAME / NEW FILE MODAL */}
      {modal && (
        <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setModal(null)}>
          <div style={{ background: '#111', padding: '24px', borderRadius: '12px', minWidth: '320px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, color: 'white', marginBottom: '16px' }}>{modal.type === 'rename' ? 'Rename' : modal.type === 'newFile' ? 'New File' : 'New Folder'}</h3>
            <input className="search-box" autoFocus type="text" value={modalInput} onChange={e => setModalInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleModalSubmit()} style={{ marginBottom: '20px' }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button onClick={() => setModal(null)} style={{ padding: '8px 16px', cursor: 'pointer', background: 'transparent', color: '#888', border: 'none' }}>Cancel</button>
              <button onClick={handleModalSubmit} style={{ padding: '8px 16px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>Confirm</button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW SUBTREE MODAL */}
      {subtreeModal && (
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setSubtreeModal(null)}>
          <div style={{ width: '80%', height: '80%', background: '#111', borderRadius: '12px', border: '1px solid #333', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '12px', background: '#222', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 'bold', color: 'white' }}>Subtree: {subtreeModal.data.label}</span>
              <button onClick={() => setSubtreeModal(null)} style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', fontSize: '16px' }}>❌</button>
            </div>
            <div style={{ flex: 1 }}>
              <ReactFlow
                nodes={getSubtreeData(subtreeModal).nodes}
                edges={getSubtreeData(subtreeModal).edges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                fitView
                defaultEdgeOptions={{ type: 'step' }}
              >
                <Background variant={BackgroundVariant.Dots} />
                <Controls />
              </ReactFlow>
            </div>
          </div>
        </div>
      )}

      {/* PATH FINDER MODAL */}
      {isPathOpen && (
        <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setIsPathOpen(false)}>
          <div style={{ background: '#111', padding: '24px', borderRadius: '16px', width: '300px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 20px 50px rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column', gap: '16px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <h3 style={{ margin: 0, color: 'white', fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#a855f7' }}>⚡</span> Subtree Finder
              </h3>
              <button onClick={() => setIsPathOpen(false)} style={{ background: 'transparent', border: 'none', color: '#666', cursor: 'pointer', fontSize: '18px' }}>×</button>
            </div>

            <Autocomplete label="Source" placeholder="Start (Parent)..." options={autocompleteOptions} onSelect={setSourceId} />
            <Autocomplete label="Destination" placeholder="End (Child)..." options={autocompleteOptions} onSelect={setDestId} />

            <button onClick={() => { handleFindPath(); setIsPathOpen(false); }} style={{ marginTop: '8px', padding: '10px', background: '#a855f7', border: 'none', borderRadius: '8px', color: 'white', fontWeight: 'bold', cursor: 'pointer', transition: 'filter 0.2s', fontSize: '13px' }} onMouseEnter={e => e.currentTarget.style.filter = 'brightness(1.1)'} onMouseLeave={e => e.currentTarget.style.filter = 'brightness(1)'}>
              Show Path
            </button>
          </div>
        </div>
      )}
    </div>
  );
}