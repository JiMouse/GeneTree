/**
 * BiometricChart.jsx
 * D3-based growth curve chart with SD bands and patient data point.
 */

import { useRef, useEffect } from 'react';
import * as d3 from 'd3';
import { BIOMETRIC_REFS, interpolate } from '../config/biometricReferences.js';
import { useLanguage } from '../i18n/LanguageContext.jsx';

const CHART_W = 520;
const CHART_H = 340;
const MARGIN = { top: 20, right: 30, bottom: 40, left: 50 };

const SD_LEVELS = [-3, -2, 0, 2, 3];
const SD_COLORS = { '-3': '#fca5a5', '-2': '#f87171', '0': '#3b82f6', '2': '#f87171', '3': '#fca5a5' };
const SD_DASH   = { '-3': '4,3', '-2': '6,3', '0': '', '2': '6,3', '3': '4,3' };
const SD_WIDTH  = { '-3': 1, '-2': 1.5, '0': 2, '2': 1.5, '3': 1 };

const LABELS = {
  height: { en: 'cm', fr: 'cm' },
  weight: { en: 'kg', fr: 'kg' },
  bmi:    { en: 'kg/m²', fr: 'kg/m²' },
  hc:     { en: 'cm', fr: 'cm' },
};

export default function BiometricChart({
  sex = 'M',
  measureType = 'height',
  patientAge,
  patientValue,
  prevAge,
  prevValue,
  tmpData,
}) {
  const svgRef = useRef(null);
  const { t, lang } = useLanguage();

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const table = BIOMETRIC_REFS[measureType]?.[sex];
    if (!table || table.length === 0) return;

    const w = CHART_W - MARGIN.left - MARGIN.right;
    const h = CHART_H - MARGIN.top - MARGIN.bottom;

    const maxAge = measureType === 'bmi' ? 20 : 18;
    const xScale = d3.scaleLinear().domain([0, maxAge]).range([0, w]);

    // Compute y domain from SD bands
    const allVals = [];
    for (const entry of table) {
      for (const level of SD_LEVELS) {
        allVals.push(entry.mean + level * entry.sd);
      }
    }
    if (patientValue) allVals.push(patientValue);
    if (prevValue) allVals.push(prevValue);
    const yMin = Math.max(0, d3.min(allVals) - 2);
    const yMax = d3.max(allVals) + 2;
    const yScale = d3.scaleLinear().domain([yMin, yMax]).range([h, 0]);

    const g = svg
      .attr('width', CHART_W)
      .attr('height', CHART_H)
      .append('g')
      .attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);

    // Background
    g.append('rect').attr('width', w).attr('height', h).attr('fill', '#f8fafc').attr('rx', 4);

    // Grid
    const xAxis = d3.axisBottom(xScale).ticks(maxAge <= 20 ? 10 : 9);
    const yAxis = d3.axisLeft(yScale).ticks(8);
    g.append('g').attr('transform', `translate(0,${h})`).call(xAxis)
      .selectAll('text').attr('font-size', '10px');
    g.append('g').call(yAxis)
      .selectAll('text').attr('font-size', '10px');

    // Grid lines
    g.append('g').attr('class', 'grid')
      .selectAll('line')
      .data(yScale.ticks(8))
      .join('line')
      .attr('x1', 0).attr('x2', w)
      .attr('y1', d => yScale(d)).attr('y2', d => yScale(d))
      .attr('stroke', '#e2e8f0').attr('stroke-dasharray', '2,2');

    // SD band lines
    for (const level of SD_LEVELS) {
      const lineData = table
        .filter(d => d.age <= maxAge)
        .map(d => ({ age: d.age, val: d.mean + level * d.sd }));

      const line = d3.line()
        .x(d => xScale(d.age))
        .y(d => yScale(d.val))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(lineData)
        .attr('d', line)
        .attr('fill', 'none')
        .attr('stroke', SD_COLORS[level])
        .attr('stroke-width', SD_WIDTH[level])
        .attr('stroke-dasharray', SD_DASH[level] || null);

      // Label at end
      const last = lineData[lineData.length - 1];
      if (last) {
        const label = level === 0 ? 'M' : `${level > 0 ? '+' : ''}${level}`;
        g.append('text')
          .attr('x', xScale(last.age) + 3)
          .attr('y', yScale(last.val) + 3)
          .attr('font-size', '9px')
          .attr('fill', SD_COLORS[level])
          .text(label);
      }
    }

    // Fill between -2 and +2
    const area = d3.area()
      .x(d => xScale(d.age))
      .y0(d => yScale(d.mean - 2 * d.sd))
      .y1(d => yScale(d.mean + 2 * d.sd))
      .curve(d3.curveMonotoneX);
    g.append('path')
      .datum(table.filter(d => d.age <= maxAge))
      .attr('d', area)
      .attr('fill', '#3b82f6')
      .attr('opacity', 0.06);

    // TMP target on height chart
    if (measureType === 'height' && tmpData) {
      const y = yScale(tmpData.tmp);
      const yLo = yScale(tmpData.range[0]);
      const yHi = yScale(tmpData.range[1]);
      g.append('rect')
        .attr('x', 0).attr('width', w)
        .attr('y', yHi).attr('height', yLo - yHi)
        .attr('fill', '#10b981').attr('opacity', 0.08);
      g.append('line')
        .attr('x1', 0).attr('x2', w)
        .attr('y1', y).attr('y2', y)
        .attr('stroke', '#10b981').attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '6,4');
      g.append('text')
        .attr('x', 4).attr('y', y - 4)
        .attr('font-size', '9px').attr('fill', '#10b981')
        .text('TMP');
    }

    // Previous point + line to current
    if (prevAge != null && prevValue != null && patientAge != null && patientValue != null) {
      g.append('line')
        .attr('x1', xScale(prevAge)).attr('y1', yScale(prevValue))
        .attr('x2', xScale(patientAge)).attr('y2', yScale(patientValue))
        .attr('stroke', '#ef4444').attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '4,3');
      g.append('circle')
        .attr('cx', xScale(prevAge)).attr('cy', yScale(prevValue))
        .attr('r', 4).attr('fill', '#fca5a5').attr('stroke', '#ef4444').attr('stroke-width', 1.5);
    }

    // Patient data point
    if (patientAge != null && patientValue != null) {
      g.append('circle')
        .attr('cx', xScale(patientAge))
        .attr('cy', yScale(patientValue))
        .attr('r', 5)
        .attr('fill', '#ef4444')
        .attr('stroke', '#fff')
        .attr('stroke-width', 2);
    }

    // Axis labels
    g.append('text')
      .attr('x', w / 2).attr('y', h + 35)
      .attr('text-anchor', 'middle').attr('font-size', '11px').attr('fill', '#64748b')
      .text(lang === 'fr' ? 'Âge (années)' : 'Age (years)');
    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -h / 2).attr('y', -38)
      .attr('text-anchor', 'middle').attr('font-size', '11px').attr('fill', '#64748b')
      .text(LABELS[measureType]?.[lang] || '');

  }, [sex, measureType, patientAge, patientValue, prevAge, prevValue, tmpData, lang]);

  return <svg ref={svgRef} className="w-full" viewBox={`0 0 ${CHART_W} ${CHART_H}`} />;
}
