/**
 * FloatingNodeMenu.jsx
 * A position:fixed HTML overlay anchored next to the selected pedigree node.
 * Provides context-aware relationship actions with auto-select chaining support.
 * The header bar is a drag handle so the user can reposition the menu freely.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { UserPlus, Trash2, Baby, GripVertical } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { spacing } from '../styles/design-system.js';

const NODE_SIZE = spacing.pedigree.nodeSize;
const MENU_WIDTH = 200;
const MENU_OFFSET = 12; // gap between node right edge and menu left edge

export default function FloatingNodeMenu({
  selectedNode,
  selectedId,
  nodes,
  svgRef,
  transform,
  onAddParents,
  onAddPartner,
  onAddRelative,
  onAddFoetus,
  onDeleteSelectedNodes,
  onDismiss,
}) {
  const { t } = useLanguage();
  const menuRef = useRef(null);
  const [showFoetusPanel, setShowFoetusPanel] = useState(false);
  const [foetusType, setFoetusType] = useState(null);
  const [foetusWeeks, setFoetusWeeks] = useState('');
  const [position, setPosition] = useState({ top: -9999, left: -9999 });
  const [dragOffset, setDragOffset] = useState({ dx: 0, dy: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  const dragRef = useRef(null); // { startX, startY, startDx, startDy }

  // ── CONTEXT FLAGS ──────────────────────────────────────────────────────────
  const hasParents = !!(selectedNode?.father || selectedNode?.mother);

  // ── POSITION CALCULATION ───────────────────────────────────────────────────
  const computePosition = useCallback(() => {
    if (!svgRef?.current || !selectedId) return;
    const layoutNode = nodes.find(n => n.id === selectedId);
    if (!layoutNode) return;

    const svgRect = svgRef.current.getBoundingClientRect();
    const screenCX = svgRect.left + layoutNode.x * transform.k + transform.x;
    const screenCY = svgRect.top  + layoutNode.y * transform.k + transform.y;

    let left = screenCX + (NODE_SIZE / 2) * transform.k + MENU_OFFSET;
    let top  = screenCY - NODE_SIZE / 2;

    const menuHeight = menuRef.current?.offsetHeight ?? 300;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (left + MENU_WIDTH > vw - 8) {
      left = screenCX - (NODE_SIZE / 2) * transform.k - MENU_OFFSET - MENU_WIDTH;
    }
    left = Math.max(8, left);
    top = Math.max(8, Math.min(top, vh - menuHeight - 8));

    setPosition({ top, left });
  }, [svgRef, selectedId, nodes, transform]);

  // Recompute base position on node/transform change (no animation reset)
  useEffect(() => {
    computePosition();
  }, [selectedId, nodes, transform]);

  // Trigger appear animation only when the selected node changes
  useEffect(() => {
    setAnimKey(k => k + 1);
  }, [selectedId]);

  useEffect(() => {
    window.addEventListener('resize', computePosition);
    return () => window.removeEventListener('resize', computePosition);
  }, [computePosition]);

  // ── DRAG LOGIC ─────────────────────────────────────────────────────────────
  const handleDragStart = (e) => {
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startDx: dragOffset.dx,
      startDy: dragOffset.dy,
    };
    setIsDragging(true);
  };

  useEffect(() => {
    const onMouseMove = (e) => {
      if (!dragRef.current) return;
      setDragOffset({
        dx: dragRef.current.startDx + e.clientX - dragRef.current.startX,
        dy: dragRef.current.startDy + e.clientY - dragRef.current.startY,
      });
    };
    const onMouseUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setIsDragging(false);
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  // Reset drag offset when a different node is selected
  useEffect(() => {
    setDragOffset({ dx: 0, dy: 0 });
  }, [selectedId]);

  // ── DISMISS HANDLERS ───────────────────────────────────────────────────────
  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === 'Escape') onDismiss(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDismiss]);

  useEffect(() => {
    const onPointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        if (e.target.closest('.dm-sidebar')) return;
        onDismiss();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, false);
    return () => document.removeEventListener('pointerdown', onPointerDown, false);
  }, [onDismiss]);

  // Reset foetus panel when selected node changes
  useEffect(() => {
    setShowFoetusPanel(false);
    setFoetusType(null);
    setFoetusWeeks('');
  }, [selectedId]);

  if (!selectedNode) return null;
  if (!nodes.find(n => n.id === selectedId)) return null;

  const btnFull = 'w-full text-left px-3 py-2 text-sm rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors flex items-center gap-2 cursor-pointer font-medium text-slate-700';
  const btnHalf = 'flex-1 py-2 text-sm rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer font-medium text-slate-700';

  return (
    <div
      ref={menuRef}
      key={animKey}
      style={{
        position: 'fixed',
        top: position.top + dragOffset.dy,
        left: position.left + dragOffset.dx,
        width: MENU_WIDTH,
        borderRadius: 12,
        border: '1px solid #e2e8f0',
        boxShadow: isDragging
          ? '0 8px 24px rgba(0,0,0,0.14)'
          : '0 4px 16px rgba(0,0,0,0.08)',
        backgroundColor: '#ffffff',
        zIndex: 9999,
        animation: 'floatingMenuAppear 120ms ease-out both',
        overflow: 'hidden',
        userSelect: 'none',
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* ── DRAG HANDLE / HEADER ────────────────────────────────────────── */}
      <div
        onMouseDown={handleDragStart}
        style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
        className="flex items-center gap-1 px-2 pt-2 pb-1 select-none"
      >
        <GripVertical size={12} className="text-slate-300 shrink-0" />
        <p className="text-[11px] uppercase font-semibold text-slate-400 tracking-wide">
          {t('fnm.sectionStructure')}
        </p>
      </div>

      <div className="px-2 pb-2 space-y-1.5">

        {/* Parents — only if node has no parents */}
        {!hasParents && (
          <button className={btnFull} onClick={() => onAddParents(selectedId)}>
            <UserPlus size={13} className="text-slate-500 shrink-0" />
            {t('dm.addParents')}
          </button>
        )}

        {/* Spouse — always available */}
        <button className={btnFull} onClick={() => onAddPartner(selectedId)}>
          <UserPlus size={13} className="text-slate-500 shrink-0" />
          {t('dm.addPartner')}
        </button>

        {/* Divider */}
        <div className="h-px bg-slate-200" />

        {/* Siblings row */}
        <div className="flex gap-1.5">
          <button
            className={`${btnHalf} border-l-2 border-blue-300`}
            onClick={() => onAddRelative(selectedId, 'sibling', 'M')}
          >
            <UserPlus size={12} className="text-blue-500 shrink-0" />
            <span className="text-blue-700">{t('dm.addBro')}</span>
          </button>
          <button
            className={`${btnHalf} border-l-2 border-pink-300`}
            onClick={() => onAddRelative(selectedId, 'sibling', 'F')}
          >
            <UserPlus size={12} className="text-pink-500 shrink-0" />
            <span className="text-pink-700">{t('dm.addSis')}</span>
          </button>
        </div>

        {/* Children row */}
        <div className="flex gap-1.5">
          <button
            className={`${btnHalf} border-l-2 border-blue-300`}
            onClick={() => onAddRelative(selectedId, 'child', 'M')}
          >
            <UserPlus size={12} className="text-blue-500 shrink-0" />
            <span className="text-blue-700">{t('dm.addSon')}</span>
          </button>
          <button
            className={`${btnHalf} border-l-2 border-pink-300`}
            onClick={() => onAddRelative(selectedId, 'child', 'F')}
          >
            <UserPlus size={12} className="text-pink-500 shrink-0" />
            <span className="text-pink-700">{t('dm.addDau')}</span>
          </button>
        </div>

        {/* Divider + Foetus — always available */}
        <div className="h-px bg-slate-200" />
        <button
          className={`${btnFull}${showFoetusPanel ? ' bg-amber-50 hover:bg-amber-100' : ''}`}
          onClick={() => setShowFoetusPanel(prev => !prev)}
        >
          <Baby size={13} className="text-amber-600 shrink-0" />
          <span className={showFoetusPanel ? 'text-amber-700' : ''}>{t('dm.addFoetus')}</span>
        </button>

        {showFoetusPanel && (
          <div className="pl-2 border-l-2 border-amber-300 space-y-0.5">
            {[
              { key: 'ongoing', label: t('dm.foetusModal.ongoing') },
              { key: 'FCS',     label: t('dm.foetusModal.fcs') },
              { key: 'MFIU',    label: t('dm.foetusModal.mfiu') },
              { key: 'IMG',     label: t('dm.foetusModal.img') },
              { key: 'ectopic', label: t('dm.foetusModal.ectopic') },
            ].map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer px-1 py-0.5 hover:bg-slate-50 rounded text-xs">
                <input
                  type="radio"
                  name={`fnm-foetusType-${selectedId}`}
                  checked={foetusType === key}
                  onChange={() => setFoetusType(key)}
                />
                {label}
              </label>
            ))}
            {foetusType === 'ongoing' && (
              <input
                type="number"
                value={foetusWeeks}
                onChange={(e) => setFoetusWeeks(e.target.value)}
                placeholder={t('dm.foetusModal.pregnancyWeeks')}
                className="w-full mt-1 px-2 py-1 border border-slate-200 rounded text-xs"
                min="1" max="42"
              />
            )}
            <button
              disabled={!foetusType}
              onClick={() => { onAddFoetus(selectedId, foetusType, foetusWeeks || null); onDismiss(); }}
              className="w-full mt-1 bg-amber-600 text-white py-1 rounded text-xs hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {t('dm.foetusModal.confirm')}
            </button>
          </div>
        )}

        {/* Divider + Delete */}
        <div className="h-px bg-slate-200" />
        <button
          className="w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-red-50 transition-colors flex items-center gap-2 cursor-pointer text-red-500"
          onClick={() => { onDeleteSelectedNodes(); onDismiss(); }}
        >
          <Trash2 size={13} className="shrink-0" />
          {t('dm.deleteIndividual')}
        </button>

      </div>
    </div>
  );
}
