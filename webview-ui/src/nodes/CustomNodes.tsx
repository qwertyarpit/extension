import { Handle, Position } from '@xyflow/react';

// --- STYLES ---
const getBorderRadius = (shape: string) => {
  switch (shape) {
    case 'circle': return '50%';
    case 'round': return '12px';
    default: return '0px';
  }
};

const getDimensions = (size: string, shape: string) => {
  let baseSize = 70;
  if (size === 'small') baseSize = 50;
  if (size === 'large') baseSize = 100;
  return {
    width: `${baseSize}px`, height: `${baseSize}px`,
    fontSize: size === 'small' ? '16px' : size === 'large' ? '24px' : '20px'
  };
};

// --- GENERIC FLIP CARD ---
const FlipCard = ({ data, sourcePosition, targetPosition, defaultShape, defaultColor, defaultSize }: any) => {
  const shape = data.shape || defaultShape;
  const color = data.color || defaultColor;
  const size = data.size || defaultSize;
  const textColor = data.textColor || '#000000';

  const borderRadius = getBorderRadius(shape);
  const { width, height, fontSize } = getDimensions(size, shape);

  const highlightStyle = data.isMatch ? { border: '3px solid #ff4444', boxShadow: '0 0 20px #ff4444' } : {};
  const detailLines = (data.details || '').split(', ');

  return (
    <div style={{ width, height, position: 'relative' }}>
      <Handle type="target" position={targetPosition || Position.Top} style={{ background: '#fff' }} />
      <div className="node-perspective">
        <div className="node-inner">
          {/* FRONT */}
          <div className="node-face node-front" style={{ backgroundColor: color, color: textColor, borderRadius, ...highlightStyle }}>
            <div style={{ fontSize, marginBottom: '4px' }}>{defaultShape === 'square' ? '📂' : '📄'}</div>
            <div style={{ fontSize: size === 'small' ? '8px' : '10px', fontWeight: 'bold', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '90%' }}>{data.label}</div>
          </div>
          {/* BACK */}
          <div className="node-face node-back" style={{ borderRadius, padding: '6px', backgroundColor: '#1a1a1a', color: '#fff', justifyContent: 'center' }}>
            {detailLines.map((line: string, i: number) => (
              <div key={i} style={{ fontSize: size === 'small' ? '8px' : '9px', lineHeight: '1.2', color: i === 2 ? '#3b82f6' : '#ccc', fontWeight: i === 2 ? 'bold' : 'normal' }}>{line}</div>
            ))}
          </div>
        </div>
      </div>
      <Handle type="source" position={sourcePosition || Position.Bottom} style={{ background: '#fff' }} />
    </div>
  );
};

// --- NEW: CLUSTER NODE (The "+10 Files" Button) ---
const ClusterCard = ({ data, targetPosition }: any) => {
  return (
    <div style={{
      padding: '8px 16px',
      borderRadius: '20px',
      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', // Green Gradient
      color: 'white',
      border: '1px solid rgba(255,255,255,0.2)',
      boxShadow: '0 4px 10px rgba(16, 185, 129, 0.3)',
      cursor: 'pointer',
      fontSize: '12px',
      fontWeight: 'bold',
      textAlign: 'center',
      minWidth: '80px',
      position: 'relative'
    }}>
      <Handle type="target" position={targetPosition || Position.Top} style={{ background: '#fff', top: '-5px' }} />
      {data.label}
    </div>
  );
};

// --- NEW: CLOSE CLUSTER BUTTON ---
const CloseClusterCard = ({ data, targetPosition, sourcePosition }: any) => {
  return (
    <div
      title="Collapse Group"
      style={{
        padding: '6px 12px',
        borderRadius: '20px',
        background: '#e11d48', // Red-ish pink
        color: 'white',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        boxShadow: '0 4px 10px rgba(225, 29, 72, 0.4)',
        border: '1px solid rgba(255,255,255,0.2)',
        fontSize: '11px',
        fontWeight: '600',
        minWidth: '80px',
        position: 'relative'
      }}>
      {/* Input Handle (From Parent Folder) */}
      <Handle type="target" position={targetPosition || Position.Top} style={{ background: '#fff', top: '-4px' }} />

      Close Files

      {/* Output Handle (To Files) */}
      <Handle type="source" position={sourcePosition || Position.Bottom} style={{ background: '#fff', bottom: '-4px' }} />
    </div>
  );
};

export const FolderNode = ({ data, sourcePosition, targetPosition }: any) => <FlipCard data={data} sourcePosition={sourcePosition} targetPosition={targetPosition} defaultShape="square" defaultColor="#FFD700" defaultSize="medium" />;
export const FileNode = ({ data, sourcePosition, targetPosition }: any) => <FlipCard data={data} sourcePosition={sourcePosition} targetPosition={targetPosition} defaultShape="circle" defaultColor="#ADD8E6" defaultSize="medium" />;
export const FileClusterNode = ({ data, targetPosition }: any) => <ClusterCard data={data} targetPosition={targetPosition} />;
// Export new node
export const CloseClusterNode = ({ data, targetPosition, sourcePosition }: any) =>
  <CloseClusterCard data={data} targetPosition={targetPosition} sourcePosition={sourcePosition} />;