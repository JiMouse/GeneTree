/**
 * PedigreeCanvas.jsx
 * Handles all pedigree rendering logic including Bennett and Classic renderers,
 * zoom/pan functionality, node interactions, and visual components.
 */

import React, { useRef, useEffect, useMemo, useCallback, useState } from 'react';
import * as d3 from 'd3';
import { renderRelationships } from '../renderer/relationship-renderer.jsx';
import { ghostLinks, labelLayout, nameMaxChars, wrapName } from '../renderer/relationship-geometry.js';
import { isOngoingFoetus } from '../utils/pregnancy.js';
import { colors, spacing } from '../styles/design-system.js';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { commentOnDrawing } from '../utils/commentText.js';
import { ClinicalButton } from './ClinicalUI.jsx';
import { getDiseaseColor } from '../config/diseases.js';

const NODE_SIZE = spacing.pedigree.nodeSize;

// Helper Components
// A name on one or more lines (wrapName), the first at y, one every 13 px below
const NameText = ({ lines, y, halo = true }) => (
  <text
    y={y}
    textAnchor="middle"
    {...(halo ? HALO : {})}
    className="text-[11px] font-bold fill-slate-700 select-none pointer-events-none uppercase tracking-wide"
    data-testid="node-name"
  >
    {lines.map((line, i) => (
      <tspan key={i} x={0} dy={i === 0 ? 0 : 13}>{line}</tspan>
    ))}
  </text>
);

// A thin white outline around the text under the symbols: a line that has to cross it (the line from a
// couple down to its children) stops at the letters instead of running through them
const HALO = { stroke: '#ffffff', strokeWidth: 3, paintOrder: 'stroke', strokeLinejoin: 'round' };

const DraggableConditionLabels = ({ nodeId, conditionLabels, baseY, conditionLabelPositions, setConditionLabelPositions }) => {
  const blockRef = useRef(null);
  const position = conditionLabelPositions[nodeId] || { x: 0, y: 0 };

  useEffect(() => {
    if (blockRef.current) {
      const element = d3.select(blockRef.current);
      element.attr('transform', `translate(${position.x}, ${position.y + baseY})`);
    }
  }, [position, baseY]);

  useEffect(() => {
    if (!blockRef.current || conditionLabels.length === 0) return;

    const element = d3.select(blockRef.current);

    const drag = d3.drag()
      .subject(() => ({ x: position.x, y: position.y }))
      .on('start', () => element.attr("cursor", "grabbing"))
      .on('drag', (e) => {
        const newX = e.x;
        const newY = e.y;
        setConditionLabelPositions(prev => ({
          ...prev,
          [nodeId]: { x: newX, y: newY }
        }));
        element.attr('transform', `translate(${newX}, ${newY + baseY})`);
      })
      .on('end', () => element.attr("cursor", "grab"));

    element.call(drag);
    return () => element.on('.drag', null);
  }, [conditionLabels.length, nodeId, setConditionLabelPositions, baseY]);

  if (conditionLabels.length === 0) return null;

  const lineHeight = 12;
  const padding = 4;
  const blockWidth = 120;
  const blockHeight = conditionLabels.length * lineHeight + padding * 2;

  return (
    <g
      ref={blockRef}
      transform={`translate(${position.x}, ${position.y + baseY})`}
      className="condition-labels-block cursor-grab"
      data-node-id={nodeId}
      data-block-type="condition-labels"
    >
      {/* hit area to drag the block; no background: the text's outline keeps it readable over a line */}
      <rect
        x={-blockWidth/2}
        y={-padding}
        width={blockWidth}
        height={blockHeight}
        fill="transparent"
        stroke="none"
        rx="3"
      />
      {conditionLabels.map((label, i) => (
        <text
          key={`${nodeId}-condition-${i}`}
          x={0}
          y={i * lineHeight + lineHeight / 2}
          textAnchor="middle"
          {...HALO}
          className="text-[10px] fill-slate-700 select-none pointer-events-none"
        >
          {label}
        </text>
      ))}
    </g>
  );
};

const DraggableLegend = ({ diseases, position, onDrag }) => {
  const { t } = useLanguage();
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return;
    const element = d3.select(ref.current);

    const drag = d3.drag()
      .subject(() => ({ x: position.x, y: position.y }))
      .on('start', () => element.attr("cursor", "grabbing"))
      .on('drag', (e) => {
          onDrag(e.x, e.y);
      })
      .on('end', () => element.attr("cursor", "grab"));

    element.call(drag);
    return () => element.on('.drag', null);
  }, [onDrag, position]);

  if (diseases.length === 0) return null;

  const padding = 15;
  const itemHeight = 24;
  const width = 200;
  const height = padding * 2 + diseases.length * itemHeight + 10;

  return (
    <g ref={ref} transform={`translate(${position.x},${position.y})`} className="legend-group cursor-grab" id="legend-group">
      <defs>
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="2" dy="2" stdDeviation="3" floodOpacity="0.15"/>
        </filter>
      </defs>
      <rect width={width} height={height} rx="8" fill="white" stroke="#e2e8f0" strokeWidth="1" filter="url(#shadow)"/>
      <text x={padding} y={padding + 10} className="text-xs font-bold uppercase fill-slate-500 pointer-events-none">{t('legend.title')}</text>
      {diseases.map((d, i) => (
        <g key={i} transform={`translate(${padding}, ${padding + 35 + i * itemHeight})`}>
          <circle r={6} fill={d.color} stroke="#334155" strokeWidth="1" />
          <text x={15} y={4} className="text-xs font-medium fill-slate-700 pointer-events-none">{d.name}</text>
        </g>
      ))}
    </g>
  );
};

// A stillbirth's comment that is only its term ("26 SA"): already under the symbol ("MFIU 26 SA")
const stillbirthTermOnly = (ind) => ind.terminated_type === 'SB'
  && /^\s*(?:à\s*|a\s*)?\d{1,2}\s*(?:SA|sem\w*|wk|weeks?|w|GA)\s*\.?\s*$/i.test(String(ind.comment || ''));

// ── Draggable comment text box ──────────────────────────────────────────
const DraggableComment = ({ nodeId, individual, position, onDrag }) => {
  const { lang } = useLanguage();
  const text = commentOnDrawing(individual, lang);   // its HPO signs counted: "+ 11 signes HPO"
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return;
    const element = d3.select(ref.current);

    const drag = d3.drag()
      .subject(() => ({ x: position.x, y: position.y }))
      .on('start', () => element.attr('cursor', 'grabbing'))
      .on('drag', (e) => { onDrag(e.x, e.y); })
      .on('end', () => element.attr('cursor', 'grab'));

    element.call(drag);
    return () => element.on('.drag', null);
  }, [onDrag, position]);

  // Wrap text into lines of ~22 chars
  const words = text.split(' ');
  const lines = [];
  let current = '';
  words.forEach(word => {
    if ((current + (current ? ' ' : '') + word).length > 22) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  });
  if (current) lines.push(current);

  const lineHeight = 13;
  const paddingX = 8;
  const paddingY = 6;
  const boxWidth = 140;
  const boxHeight = lines.length * lineHeight + paddingY * 2;

  return (
    <g
      ref={ref}
      transform={`translate(${position.x},${position.y})`}
      className="cursor-grab"
      data-node-id={nodeId}
      data-block-type="comment"
    >
      <title>{individual.comment}</title>
      <rect
        width={boxWidth}
        height={boxHeight}
        rx="4"
        fill="white"
        stroke="#fbbf24"
        strokeWidth="1.5"
        filter="url(#shadow)"
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={paddingX}
          y={paddingY + (i + 1) * lineHeight - 2}
          className="text-[10px] fill-slate-700 select-none pointer-events-none"
          fontSize="10"
          fontFamily="sans-serif"
        >
          {line}
        </text>
      ))}
    </g>
  );
};

// Donor type abbreviation
const DONOR_LABELS = { egg: 'E', sperm: 'S', embryo: 'Em', surrogate: 'GC' };

// Copy number labels
const COPY_NUMBER_LABELS = { het: 'Het', hom: 'Hom', compound_het: 'CH' };

const ClinicalNodeShape = ({ node, size }) => {
  const {
    sex, conditions, carrier, obligate, terminated, terminated_type,
    adoption_type, copy_number, donor_type, ashkenazi,
    infertility, foetus, anticipation, gender_identity
  } = node;

  const hasConditions = conditions && conditions.length > 0;
  const conditionList = conditions || [];
  // a stillbirth (SB, MFIU) is not drawn as a pregnancy loss: Bennett gives it the symbol of the sex, struck through
  const isTerminated = (terminated || terminated_type) && terminated_type !== 'SB';

  // 1. Base shape path
  let shapePath = "";
  if (isTerminated) {
    // Upward-pointing triangle for all pregnancy losses
    shapePath = `M ${-size/2} ${size/2} L 0 ${-size/2} L ${size/2} ${size/2} Z`;
  } else if (sex === 'M') {
    shapePath = `M ${-size/2} ${-size/2} h ${size} v ${size} h ${-size} Z`;
  } else if (sex === 'F') {
    shapePath = d3.arc().innerRadius(0).outerRadius(size/2).startAngle(0).endAngle(2 * Math.PI)();
  } else {
    shapePath = `M 0 ${-size/2} L ${size/2} 0 L 0 ${size/2} L ${-size/2} 0 Z`;
  }

  // 2. Disease slices (only for non-terminated nodes)
  const slices = useMemo(() => {
    if (!hasConditions || isTerminated) return [];
    if (sex === 'M') {
      const segmentWidth = size / conditionList.length;
      return conditionList.map((d, i) => ({
        type: 'rect',
        x: -size/2 + i * segmentWidth,
        y: -size/2,
        width: segmentWidth,
        height: size,
        fill: d.color || getDiseaseColor(d.name)
      }));
    } else if (sex === 'F') {
      const pie = d3.pie().value(1)(conditionList);
      return pie.map((slice, i) => ({
        type: 'path',
        path: d3.arc().innerRadius(0).outerRadius(size/2).startAngle(slice.startAngle).endAngle(slice.endAngle)(),
        fill: conditionList[i].color || getDiseaseColor(conditionList[i].name)
      }));
    }
    return [];
  }, [conditionList, size, sex, isTerminated]);

  return (
    <g>
      {/* Copy number label above node (green) */}
      {copy_number && COPY_NUMBER_LABELS[copy_number] && (
        <text
          y={-size/2 - 7}
          textAnchor="middle"
          fill="#16a34a"
          fontSize="9"
          fontWeight="700"
          className="select-none pointer-events-none"
        >
          {COPY_NUMBER_LABELS[copy_number]}
        </text>
      )}

      {/* Gender identity badge (purple, top-left) */}
      {gender_identity && (
        <text
          x={-size/2}
          y={-size/2 - 3}
          fill="#7c3aed"
          fontSize="8"
          fontWeight="700"
          textAnchor="start"
          className="select-none pointer-events-none"
        >
          {gender_identity}
        </text>
      )}

      {/* Anticipation: red asterisk above node */}
      {anticipation && (
        <text
          y={-size/2 - 4}
          textAnchor="middle"
          fill="#ef4444"
          fontSize="13"
          fontWeight="700"
          className="select-none pointer-events-none"
        >
          *
        </text>
      )}

      {/* Donor type badge (blue, top-right) */}
      {donor_type && DONOR_LABELS[donor_type] && (
        <text
          x={size/2 + 2}
          y={-size/2 + 7}
          fill="#3b82f6"
          fontSize="8"
          fontWeight="700"
          textAnchor="start"
          className="select-none pointer-events-none"
        >
          {DONOR_LABELS[donor_type]}
        </text>
      )}

      {/* Ashkenazi badge (black A, top-right) */}
      {ashkenazi && !donor_type && (
        <text
          x={size/2 + 2}
          y={-size/2 + 7}
          fill="#1f2937"
          fontSize="8"
          fontWeight="700"
          textAnchor="start"
          className="select-none pointer-events-none"
        >
          A
        </text>
      )}

      {/* Base shape (white fill + border) */}
      <path d={shapePath} fill="white" stroke="#334155" strokeWidth="2.5" />

      {/* Disease slices */}
      {slices.map((slice, i) => (
        slice.type === 'rect' ? (
          <rect
            key={i}
            x={slice.x} y={slice.y}
            width={slice.width} height={slice.height}
            fill={slice.fill}
            stroke="white" strokeWidth="0.5"
          />
        ) : (
          <path key={i} d={slice.path} fill={slice.fill} stroke="white" strokeWidth="0.5" />
        )
      ))}

      {/* Re-draw border over disease slices */}
      {hasConditions && !isTerminated && (
        <path d={shapePath} fill="none" stroke="#334155" strokeWidth="2.5" />
      )}

      {/* An ongoing pregnancy (Bennett): "P" inside the foetus's symbol, not in the mother's */}
      {foetus && !terminated && (
        <text
          textAnchor="middle"
          y={Math.round(size * 0.22)}
          fill="#334155"
          fontSize={Math.round(size * 0.6)}
          fontWeight="700"
          className="select-none pointer-events-none"
        >
          P
        </text>
      )}

      {/* Carrier dot (filled black circle at center) */}
      {carrier && !obligate && (
        <circle cx={0} cy={0} r={Math.round(size / 5.5)} fill="#1f2937" />
      )}

      {/* Obligate carrier (hollow ring at center) */}
      {obligate && (
        <circle cx={0} cy={0} r={Math.round(size / 4)} fill="none" stroke="#1f2937" strokeWidth="2" />
      )}

      {/* Infertility: red X through node */}
      {infertility && (
        <g>
          <line x1={-size/2 + 3} y1={-size/2 + 3} x2={size/2 - 3} y2={size/2 - 3} stroke="#ef4444" strokeWidth="2.5" />
          <line x1={size/2 - 3} y1={-size/2 + 3} x2={-size/2 + 3} y2={size/2 - 3} stroke="#ef4444" strokeWidth="2.5" />
        </g>
      )}

      {/* Ectopic: diagonal slash through terminated triangle */}
      {terminated_type === 'ectopic' && (
        <line
          x1={-size/2 + 2} y1={size/2 - 2}
          x2={size/2 - 2} y2={-size/2 + 6}
          stroke="#334155" strokeWidth="2"
        />
      )}

      {/* Adoption IN: solid brackets | Foster: dashed brackets */}
      {(adoption_type === 'in' || adoption_type === 'foster') && (
        <g
          stroke="#334155"
          strokeWidth="2"
          fill="none"
          strokeDasharray={adoption_type === 'foster' ? '4 3' : undefined}
        >
          {/* Left bracket */}
          <line x1={-size/2 - 8} y1={-size/2} x2={-size/2 - 8} y2={size/2} />
          <line x1={-size/2 - 8} y1={-size/2} x2={-size/2 - 2} y2={-size/2} />
          <line x1={-size/2 - 8} y1={size/2}  x2={-size/2 - 2} y2={size/2} />
          {/* Right bracket */}
          <line x1={size/2 + 8} y1={-size/2} x2={size/2 + 8} y2={size/2} />
          <line x1={size/2 + 8} y1={-size/2} x2={size/2 + 2} y2={-size/2} />
          <line x1={size/2 + 8} y1={size/2}  x2={size/2 + 2} y2={size/2} />
        </g>
      )}

      {/* Adoption OUT: right-pointing arrow + "OUT" label */}
      {adoption_type === 'out' && (
        <g transform={`translate(${size/2 + 4}, 0)`}>
          <polygon points="0,-5 10,0 0,5" fill="#334155" />
          <text
            x={13} y={4}
            fontSize="7"
            fill="#334155"
            fontWeight="700"
            className="select-none pointer-events-none"
          >
            OUT
          </text>
        </g>
      )}
    </g>
  );
};

// Bennett: a person drawn twice. The copy (symbol and name, no menu, not draggable) stands in the
// sibship, where the line from the parents ends; a dashed line joins it to the person.
const GhostNode = ({ node, individual, settings }) => {
  const person = individual || node.individual || node;
  return (
    <g transform={`translate(${node.ghost.x},${node.ghost.y})`} className="ghost pointer-events-none" data-ghost-of={node.id}>
      <ClinicalNodeShape node={person} size={NODE_SIZE} />
      {(person?.status === 1 || person?.terminated_type === 'SB') && (
        <line x1={-NODE_SIZE/2} y1={NODE_SIZE/2} x2={NODE_SIZE/2} y2={-NODE_SIZE/2} stroke="#1f2937" strokeWidth="2" />
      )}
      {!settings?.hideNames && (
        <NameText lines={wrapName(person?.display_name || person?.name || node.id, 12)} y={NODE_SIZE/2 + 20} halo={false} />
      )}
    </g>
  );
};

const DraggableNode = ({ node, individual, maxNameChars, onDrag, onDragEnd, isSelected, onClick, conditionLabelPositions, setConditionLabelPositions, settings }) => {
  const { lang } = useLanguage();
  const ref = useRef(null);
  const nodeRef = useRef(node);
  nodeRef.current = node;

  const person = individual || node.individual || node;

  // Condition labels for the draggable block
  const conditionLabels = useMemo(() => {
    const conditions = person?.conditions;
    if (!conditions || conditions.length === 0) return [];
    return conditions.map(condition => {
      let name = condition.name;
      if (name.length > 15) {
        const words = name.split(/\s+/);
        name = words.length > 1 ? words.map(w => w[0]).join('') : name.substring(0, 12) + '...';
      }
      if (condition.age !== undefined && condition.age !== null && condition.age !== '') {
        return `${name}: ${condition.age}`;
      }
      return name;
    });
  }, [person?.conditions]);

  // Where each line of text goes under the symbol (shared with the lines to the children)
  const labels = useMemo(() => labelLayout(person, { nodeSize: NODE_SIZE, hideNames: settings?.hideNames, nameMaxChars: maxNameChars }),
    [person, settings?.hideNames, maxNameChars]);
  const geneTestLabels = labels.genes;

  // Age / death display
  const deceasedAge = (person?.yod && person?.yob) ? person.yod - person.yob : null;
  const isStillbirth = person?.terminated_type === 'SB';
  const isDeceased = person?.status === 1 || isStillbirth;
  const showDeceasedAge = isDeceased && deceasedAge !== null;
  const hasAgeOrYob = Boolean(person?.age || person?.yob || node.age || node.yob);

  useEffect(() => {
    if (!ref.current) return;
    const element = d3.select(ref.current);
    let start = null;
    const drag = d3.drag()
      .clickDistance(5)
      .subject(() => ({ x: nodeRef.current.x, y: nodeRef.current.y }))
      .on('start', (e) => { start = { x: e.x, y: e.y }; element.attr("cursor", "grabbing"); })
      .on('drag', (e) => { onDrag(nodeRef.current.id, e.x, e.y, e.dx, e.dy); })
      .on('end', (e) => {
        element.attr("cursor", "grab");
        // the whole move, from the drag itself (the last move may not be drawn yet)
        if (onDragEnd && start) onDragEnd(nodeRef.current.id, e.x - start.x, e.y - start.y);
        start = null;
      });
    element.call(drag);
    return () => element.on('.drag', null);
  }, [onDrag, onDragEnd]);

  return (
    <g
      ref={ref}
      onMouseDown={(e) => { if (e.shiftKey) e.stopPropagation(); }}
      onClick={(e) => { e.stopPropagation(); onClick(node.id, e); }}
      transform={`translate(${node.x},${node.y})`}
      className={`cursor-grab hover:opacity-80 transition-all ${isSelected ? "opacity-100" : "opacity-90"}`}
    >
      {isSelected && (
        <circle r={NODE_SIZE * 0.8} fill="none" stroke="#3b82f6" strokeWidth="3" strokeDasharray="4 4" className="selection-halo animate-pulse" />
      )}
      {/* Hit area */}
      <rect x={-40} y={-40} width={80} height={80} fill="transparent" />

      <ClinicalNodeShape node={person} size={NODE_SIZE} />

      {/* ── Overlays (pointer-events-none) ── */}
      <g className="pointer-events-none">

        {/* Deceased diagonal slash */}
        {isDeceased && (
          <line
            x1={-NODE_SIZE/2} y1={NODE_SIZE/2}
            x2={NODE_SIZE/2}  y2={-NODE_SIZE/2}
            stroke="#1f2937" strokeWidth="2"
          />
        )}

        {/* Proband arrow (lower-left) */}
        {person?.proband && (
          <g transform={`translate(${-NODE_SIZE/2}, ${NODE_SIZE/2})`}>
            <line x1="-32" y1="32" x2="-3" y2="3" stroke="black" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M -16 3 L -3 3 L -3 16" fill="none" stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}

        {/* Consultand arrow (lower-right, mirrored) */}
        {person?.consultand && (
          <g transform={`translate(${NODE_SIZE/2}, ${NODE_SIZE/2})`}>
            <line x1="32" y1="32" x2="3" y2="3" stroke="black" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M 16 3 L 3 3 L 3 16" fill="none" stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}

        {/* Stillbirth (Bennett): "SB" and the term under the symbol, "SB 26 wk"; in French "MFIU 26 SA" */}
        {isStillbirth && (
          <text
            y={NODE_SIZE/2 + 12}
            textAnchor="middle"
            fill="#475569"
            fontSize="9"
            {...HALO}
            className="select-none"
            data-testid="stillbirth-label"
          >
            {(lang === 'fr' ? 'MFIU' : 'SB') + (person?.pregnancy_weeks ? ` ${person.pregnancy_weeks} ${lang === 'fr' ? 'SA' : 'wk'}` : '')}
          </text>
        )}

        {/* Terminated type label above triangle */}
        {person?.terminated_type && person.terminated_type !== 'ectopic' && !isStillbirth && (
          <text
            y={-NODE_SIZE/2 - 6}
            textAnchor="middle"
            fill="#475569"
            fontSize="8"
            className="select-none"
          >
            {person.terminated_type}
          </text>
        )}

      </g>

      {/* Display name */}
      {!settings?.hideNames && (
        <NameText lines={labels.nameLines.length ? labels.nameLines : [String(node.id)]} y={labels.nameY} />
      )}

      {/* Age / YOB / death display */}
      {showDeceasedAge && (
        <text y={labels.ageY ?? NODE_SIZE/2 + 35} textAnchor="middle" {...HALO} className="text-[10px] fill-slate-500 select-none pointer-events-none">
          d. {deceasedAge}y
        </text>
      )}
      {/* an ongoing pregnancy: its gestational age under the symbol (Bennett), "28 SA" / "28 wk" */}
      {!showDeceasedAge && !hasAgeOrYob && isOngoingFoetus(person) && person?.pregnancy_weeks && (
        <text y={labels.ageY ?? NODE_SIZE/2 + 35} textAnchor="middle" {...HALO} className="text-[10px] fill-slate-500 select-none pointer-events-none" data-testid="foetus-weeks">
          {person.pregnancy_weeks} {lang === 'fr' ? 'SA' : 'wk'}
        </text>
      )}
      {!showDeceasedAge && hasAgeOrYob && (
        <text y={labels.ageY ?? NODE_SIZE/2 + 35} textAnchor="middle" {...HALO} className="text-[10px] fill-slate-500 select-none pointer-events-none">
          {person?.yob ? `b.${person.yob}` : (node.yob ? `b.${node.yob}` : '')}
          {person?.age ? ` (${person.age}y)` : (node.age ? ` (${node.age}y)` : '')}
        </text>
      )}

      {/* Gene test labels */}
      {geneTestLabels.map((label, i) => (
        <text
          key={i}
          y={labels.geneYs[i]}
          textAnchor="middle"
          {...HALO}
          className="text-[10px] fill-slate-500 select-none pointer-events-none"
        >
          {label}
        </text>
      ))}

      {/* Draggable condition labels block */}
      <DraggableConditionLabels
        nodeId={node.id}
        conditionLabels={conditionLabels}
        baseY={labels.conditionsY ?? 0}
        conditionLabelPositions={conditionLabelPositions}
        setConditionLabelPositions={setConditionLabelPositions}
      />
    </g>
  );
};

// Roman numeral helper
const toRoman = (n) => {
  const vals = [1000,900,500,400,100,90,50,40,10,9,5,4,1];
  const syms = ['M','CM','D','CD','C','XC','L','XL','X','IX','V','IV','I'];
  let out = '';
  for (let i = 0; i < vals.length; i++) {
    while (n >= vals[i]) { out += syms[i]; n -= vals[i]; }
  }
  return out;
};

// Derive generation rows from node Y coordinates
const getGenerationRows = (nodes) => {
  if (!nodes || nodes.length === 0) return [];
  const yGroups = new Map();
  nodes.forEach(n => {
    const rounded = Math.round(n.y / 10) * 10;
    if (!yGroups.has(rounded)) yGroups.set(rounded, []);
    yGroups.get(rounded).push(n.x);
  });
  return [...yGroups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([y, xs]) => ({ y, minX: Math.min(...xs) }));
};

export const PedigreeCanvas = ({
  data,
  nodes,
  selectedNodeIds,
  transform,
  selectionRect,
  legendPos,
  conditionLabelPositions,
  setConditionLabelPositions,
  commentPositions,
  setCommentPositions,
  refreshKey,
  onNodeClick,
  onNodeDrag,
  onNodeDragEnd,
  onBackgroundClick,
  onGridMouseDown,
  onGridMouseMove,
  onGridMouseUp,
  onLegendDrag,
  uniqueDiseases,
  onTransform,
  zoomBehaviorRef,
  onSvgRef,
  settings,
  viewReady = true
}) => {
  const svgRef = useRef(null);
  // characters per line of each name: as wide as the distance to the nearest symbol of its row allows
  const nameChars = useMemo(() => nameMaxChars(nodes), [nodes]);

  const svgCallback = useCallback((element) => {
    svgRef.current = element;
    if (onSvgRef && element) onSvgRef(element);
  }, [onSvgRef]);

  useEffect(() => {
    if (!svgRef.current) return;
    const timer = setTimeout(() => {
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const zoom = d3.zoom()
        .scaleExtent([0.1, 4])
        .filter((event) => {
          if (event.shiftKey) return false;
          return !event.ctrlKey && !event.button;
        })
        .on('zoom', e => { if (onTransform) onTransform(e.transform); });

      zoomBehaviorRef.current = zoom;
      const selection = d3.select(svgRef.current);
      selection.on(".zoom", null);
      selection.call(zoom);

      // no starting zoom here: App's centerView() fits the family once it is drawn (a zoom of 0.5 set
      // here made the drawing jump at launch: full size, then half size in the corner, then centred)
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshKey]);

  return (
    <div className="pedigree-container">
      <svg
        ref={svgCallback}
        key={refreshKey}
        className="w-full h-full cursor-move bg-slate-50"
        onMouseDown={onGridMouseDown}
        onMouseMove={onGridMouseMove}
        onMouseUp={onGridMouseUp}
        onClick={onBackgroundClick}
      >
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e2e8f0" strokeWidth="1"/>
        </pattern>
        <rect width="100%" height="100%" fill="url(#grid)" />

        {/* hidden until the family is centred at launch, then shown with a short fade (no jump) */}
        <g className="pedigree-view" style={{ opacity: viewReady ? 1 : 0, transition: 'opacity 180ms ease-out' }}>
        {(settings?.showLegend ?? true) && (
          <DraggableLegend diseases={uniqueDiseases} position={legendPos} onDrag={onLegendDrag} />
        )}

        <g id="pedigree-root-group" transform={`translate(${transform.x},${transform.y}) scale(${transform.k})`}>
          {selectionRect && (
            <rect
              x={selectionRect.x} y={selectionRect.y}
              width={selectionRect.width} height={selectionRect.height}
              fill="rgba(59, 130, 246, 0.2)"
              stroke="#3b82f6" strokeWidth="1" strokeDasharray="4 2"
            />
          )}

          {/* Generation numbering */}
          {settings?.showGenerationNumbers && nodes.length > 0 && (() => {
            const rows = getGenerationRows(nodes);
            const globalMinX = Math.min(...nodes.map(n => n.x));
            return rows.map(({ y }, i) => (
              <text
                key={`gen-${i}`}
                x={globalMinX - 55}
                y={y + 5}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="14"
                fontStyle="italic"
                className="select-none pointer-events-none"
              >
                {toRoman(i + 1)}
              </text>
            ));
          })()}

          {nodes.length > 0 && renderRelationships(nodes, data, { nodeSize: NODE_SIZE, hideNames: settings?.hideNames })}

          {/* people drawn twice (Bennett): the dashed line and the copy */}
          {ghostLinks(nodes).map(l => (
            <path key={`ghost-link-${l.id}`} className="ghost_link" data-ghost-of={l.id} d={l.d}
              fill="none" stroke="#334155" strokeWidth="1.5" strokeDasharray="4 3" />
          ))}
          {nodes.filter(n => n.ghost).map(n => (
            <GhostNode key={`ghost-${n.id}`} node={n} individual={data.individuals.find(ind => ind.name === n.id)} settings={settings} />
          ))}

          {/* a "SansEnfant" mark is not a person: only its bar, drawn with the lines */}
          {nodes.filter(n => !n.individual?.no_children).map(n => (
            <DraggableNode
              key={n.id}
              node={n}
              maxNameChars={nameChars.get(n.id)}
              individual={data.individuals.find(ind => ind.name === n.id)}
              isSelected={selectedNodeIds.has(n.id)}
              onClick={onNodeClick}
              onDrag={onNodeDrag}
              onDragEnd={onNodeDragEnd}
              conditionLabelPositions={conditionLabelPositions}
              setConditionLabelPositions={setConditionLabelPositions}
              settings={settings}
            />
          ))}

          {/* Comment text boxes */}
          {commentPositions && setCommentPositions && data?.individuals?.filter(ind => ind.comment && !stillbirthTermOnly(ind)).map(ind => {
            const node = nodes.find(n => n.id === ind.name);
            if (!node) return null;
            const pos = commentPositions[ind.name] || { x: node.x + 35, y: node.y - 50 };
            return (
              <DraggableComment
                key={`comment-${ind.name}`}
                nodeId={ind.name}
                individual={ind}
                position={pos}
                onDrag={(x, y) => setCommentPositions(prev => ({ ...prev, [ind.name]: { x, y } }))}
              />
            );
          })}
        </g>
        </g>
      </svg>
    </div>
  );
};

export default PedigreeCanvas;
