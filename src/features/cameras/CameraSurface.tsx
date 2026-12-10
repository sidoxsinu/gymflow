import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { Equipment, Rect, Zone } from '../../../shared/domain.js';
import type { CameraRuntime } from './media.js';

export function CameraSurface({ camera, zones, equipment, editing, selectedEquipmentId, onDraw, onRequestAddEquipment }: {
  camera: CameraRuntime; zones: Zone[]; equipment: Equipment[]; editing: boolean;
  selectedEquipmentId: string | null; onDraw: (rect: Rect) => void; onRequestAddEquipment: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Rect | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const target = container.current;
    target?.appendChild(camera.video);
    if (camera.video.paused && !camera.stopped) {
      void camera.video.play().catch(() => undefined);
    }
    return () => { if (camera.video.parentNode === target) camera.video.remove(); };
  }, [camera]);
  function point(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
      y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)) };
  }
  function rectangle(event: PointerEvent<SVGSVGElement>): Rect | null {
    const start = origin.current; if (!start) return null;
    const end = point(event);
    return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(start.x - end.x), h: Math.abs(start.y - end.y) };
  }
  const selectedEquipment = equipment.find((item) => item.id === selectedEquipmentId);
  return <div className="gf-camera-surface">
    <div className="gf-video-wrap" style={{ position: 'relative' }}>
      <div ref={container} />
      <svg aria-label={`${camera.name} camera overlays${editing ? '; drag to map equipment' : ''}`} viewBox="0 0 1 1" preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: editing ? 'none' : 'auto', pointerEvents: editing ? 'auto' : 'none' }}
        onPointerDown={(event) => {
          if (!editing || !selectedEquipmentId) return;
          origin.current = point(event); event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => { if (origin.current) setDraft(rectangle(event)); }}
        onPointerUp={(event) => {
          const rect = rectangle(event); origin.current = null; setDraft(null);
          if (rect && rect.w >= 0.02 && rect.h >= 0.02) onDraw(rect);
        }} onPointerCancel={() => { origin.current = null; setDraft(null); }}>
        {zones.map((zone) => <g key={zone.id}>
          <rect {...{ x: zone.rect.x, y: zone.rect.y, width: zone.rect.w, height: zone.rect.h }} fill="transparent" stroke={zone.enabled ? '#d4f19b' : '#bcbcbc'} strokeWidth="0.005" />
        </g>)}
        {camera.boxes.map((box, index) => <rect key={index} x={box.rect.x} y={box.rect.y} width={box.rect.w} height={box.rect.h} fill="none" stroke="#fff" strokeWidth="0.004" strokeDasharray="0.01" />)}
        {draft && <rect x={draft.x} y={draft.y} width={draft.w} height={draft.h} fill="rgba(212,241,155,.2)" stroke="#d4f19b" strokeWidth="0.005" />}
      </svg>
      {zones.map((zone) => (
        <span
          key={`tag-${zone.id}`}
          className="gf-zone-tag"
          style={{ left: `${zone.rect.x * 100}%`, top: `${zone.rect.y * 100}%` }}
        >
          {equipment.find((item) => item.id === zone.equipmentId)?.name ?? zone.equipmentId}
        </span>
      ))}
      <button
        type="button"
        className="gf-camera-add-equipment"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={onRequestAddEquipment}
        aria-label="Add equipment on this camera"
      >
        <span aria-hidden="true">+</span> Add equipment
      </button>
      <span className="gf-source-label">{camera.mode.toUpperCase()}{camera.obstructed ? ' · OBSTRUCTED' : ''}</span>
    </div>
    {editing && (
      <p className="gf-hint">
        {selectedEquipment
          ? `Selected: ${selectedEquipment.name}. Drag over its position on the live view.`
          : 'Choose an equipment name, then drag over its position on the live view.'}
      </p>
    )}
  </div>;
}
