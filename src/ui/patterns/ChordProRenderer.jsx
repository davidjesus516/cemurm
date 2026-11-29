/* eslint-disable react/prop-types */
// KNOWN rule-4 violation: this pattern imports from domain/music/annotations.js.
// Tracked and removed in PR 1b by injecting a render model instead.

import { useMemo } from 'react'
import { applySubstitution, buildSubstitutionMap, noteForLine } from '../../domain/music/annotations.js'

// Build render segments from a parsed lyric line: each chord anchors the text
// that follows it (up to the next chord), so the chord renders above its lyric.
function toSegments({ text, chords }) {
  const sorted = [...chords].sort((a, b) => a.position - b.position)
  if (!sorted.length) return text ? [{ chord: null, text }] : []

  const segments = []
  if (sorted[0].position > 0) {
    segments.push({ chord: null, text: text.slice(0, sorted[0].position) })
  }
  for (let i = 0; i < sorted.length; i++) {
    const end = sorted[i + 1]?.position ?? text.length
    segments.push({ chord: sorted[i].chord, text: text.slice(sorted[i].position, end) })
  }
  return segments
}

function LyricLine({ line, substitutions, semitones, baseKey, degreeView, degreeMap }) {
  const segments = toSegments(line)
  if (!segments.length) return <div className="h-3" />

  return (
    <div className="relative whitespace-pre-wrap leading-relaxed pt-5">
      {segments.map((segment, i) => (
        <span key={i} className="relative inline">
          {segment.chord && (
            <span className="absolute -top-4 left-0 flex flex-col items-start leading-none">
              {degreeView && degreeMap && degreeMap[segment.chord] && (
                <span className="mb-0.5 text-xs font-semibold italic text-cem-secondary">
                  {degreeMap[segment.chord]}
                </span>
              )}
              <span className={`text-sm font-bold ${degreeView ? 'text-cem-secondary opacity-60' : 'text-cem-amber'}`}>
                {degreeView
                  ? segment.chord
                  : applySubstitution(segment.chord, semitones, substitutions, baseKey)}
              </span>
            </span>
          )}
          <span className="text-cem-text">{segment.text}</span>
        </span>
      ))}
    </div>
  )
}

// DOM id for a rendered section block — the scroll target of "jump to the
// anchored section" (shared comments 3.4). Depends on the section name only:
// transposeParsed keeps section blocks 1:1, so the id survives transposition.
export function sectionAnchorId(sectionName) {
  return `section-${encodeURIComponent(sectionName || '')}`
}

// 3.4: personal annotations overlay (author view only). Tracks the current
// {section} header name and each lyric line's 0-based index within it, so
// notes anchor {section, index} resolve per the 0001 schema comment.
// `onSectionComment` wires the optional per-section comment composer (shared
// comments 3.4) — absent for callers that render annotations only.
export default function ChordProRenderer({
  parsed,
  annotations = [],
  semitones = 0,
  baseKey = '',
  onSectionComment,
  highlightSection,
  degreeView = false,
  degreeMap = null,
}) {
  const { title, artist, key, sections = [] } = parsed

  const substitutions = useMemo(() => buildSubstitutionMap(annotations), [annotations])

  let sectionName = ''
  let lineInSection = 0

  return (
    <div className="rounded-lg border border-cem-elevated bg-cem-surface p-6 shadow-xs">
      {title && <h2 className="text-xl font-bold text-cem-text">{title}</h2>}
      {(artist || key) && (
        <p className="mt-1 text-sm text-cem-secondary">
          {[artist, key && `Key: ${key}`].filter(Boolean).join(' · ')}
        </p>
      )}

      <div className="mt-4 space-y-3">
        {sections.map((section, i) => {
          if (section.type === 'section') {
            sectionName = section.lines[0]?.text || ''
            lineInSection = 0
          }
          const isSection = section.type === 'section'
          return (
            <div key={i}>
              {isSection && (
                <h3
                  id={sectionAnchorId(sectionName)}
                  className={`mb-1 text-xs font-bold uppercase tracking-wider ${highlightSection === sectionName ? 'text-cem-amber' : 'text-cem-secondary'}`}
                >
                  {sectionName}
                  {onSectionComment && (
                    <button
                      type="button"
                      onClick={() => onSectionComment(sectionName)}
                      className="ml-2 rounded border border-cem-elevated px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-cem-secondary-elevated hover:bg-cem-elevated"
                    >
                      Comment
                    </button>
                  )}
                </h3>
              )}
              {section.type === 'comment' && (
                <p className="italic text-cem-secondary">{section.lines.map((line) => line.text).join(' ')}</p>
              )}
              {section.type === 'lyrics' && (
                <div className="space-y-0.5">
                  {section.lines.map((line, j) => {
                    const note = noteForLine(annotations, sectionName, lineInSection)
                    lineInSection += 1
                    return (
                      <div key={j}>
                        <LyricLine
                          line={line}
                          substitutions={substitutions}
                          semitones={semitones}
                          baseKey={baseKey}
                          degreeView={degreeView}
                          degreeMap={degreeMap}
                        />
                        {note && <p className="text-xs italic text-cem-secondary">— {note}</p>}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}