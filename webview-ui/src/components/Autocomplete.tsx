import { useState, useEffect, useRef } from 'react';

export const Autocomplete = ({ label, placeholder, options, onSelect }: any) => {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query.length > 0) {
      const lowerQuery = query.toLowerCase();
      // Filter ONLY by Label (Name)
      const filtered = options
        .filter((opt: any) => opt.label && opt.label.toLowerCase().includes(lowerQuery))
        .slice(0, 10);
      setSuggestions(filtered);
      setIsOpen(true);
    } else {
      setSuggestions([]);
      setIsOpen(false);
    }
  }, [query, options]);

  useEffect(() => {
    const handleClickOutside = (event: any) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (e: React.MouseEvent, item: any) => {
    e.stopPropagation(); // Stop click from reaching the graph
    e.preventDefault();
    setQuery(item.label);
    setIsOpen(false);
    onSelect(item.id);
  };

  return (
    <div
      className="control-group"
      ref={wrapperRef}
      style={{ position: 'relative', zIndex: isOpen ? 3000 : 2000, marginBottom: '10px' }}
      onMouseDown={e => e.stopPropagation()} // Prevent drag/pan of graph
    >
      <div className="group-label">{label}</div>
      <input
        className="search-box"
        placeholder={placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => query.length > 0 && setIsOpen(true)}
        style={{ width: '100%', boxSizing: 'border-box' }}
      />

      {isOpen && suggestions.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            width: '100%',
            maxHeight: '200px',
            overflowY: 'auto',
            background: '#111111',
            border: '1px solid #555',
            borderRadius: '0 0 4px 4px',
            boxShadow: '0 8px 20px rgba(0,0,0,1)',
            zIndex: 999999,
            marginTop: '2px',
            opacity: 1
          }}>
          {suggestions.map((item) => (
            <div
              key={item.id}
              onClick={(e) => handleSelect(e, item)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
                padding: '8px 12px',
                borderBottom: '1px solid #333',
                cursor: 'pointer',
                background: '#111111',
                color: '#e5e5e5'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = '#333333')}
              onMouseLeave={(e) => (e.currentTarget.style.background = '#111111')}
            >
              <span style={{ fontWeight: 'bold', color: item.type === 'folder' ? '#FFD700' : '#ADD8E6', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>{item.type === 'folder' ? '📂' : '📄'}</span>
                {item.label}
              </span>
              <span style={{ fontSize: '10px', color: '#888', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {item.path}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};