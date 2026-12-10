import { useEffect, useReducer, useState } from 'react';
import type { Snapshot } from '../../../shared/api.js';
import type { ConnectionState, OwnerViewProps } from '../../../shared/views.js';
import { CameraSurface } from '../cameras/CameraSurface.js';
import { OwnerSession } from './session.js';
import { OwnerSetup } from './OwnerSetup.js';
import { MemberPairing } from './MemberPairing.js';
import './owner-controls.css';

export function useOwnerController(input: { snapshot: Snapshot | null; connection: ConnectionState }): OwnerViewProps {
  const [session] = useState(() => new OwnerSession());
  const [, refresh] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    const unsubscribe = session.subscribe(refresh);
    session.mount();
    return () => { unsubscribe(); session.dispose(); };
  }, [session]);
  function showSetup(cameraId?: string) {
    session.setupOpen = true;
    if (cameraId) session.selectedCameraId = cameraId;
    session.selectedEquipmentId ??= session.config.equipment[0]?.id ?? null;
    session.notify();
    requestAnimationFrame(() => document.querySelector('.gf-owner-setup')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  return {
    gymName: session.config.gymName, mode: session.mode,
    connection: session.publishing ? input.connection : 'offline',
    machines: session.machines,
    cameras: [...session.cameras.values()].map((camera) => ({
      id: camera.id, name: camera.name, mode: camera.mode, health: camera.health,
      zoneIds: session.config.zones.filter((zone) => zone.cameraId === camera.id).map((zone) => zone.id),
      lastFrameAgeMs: camera.frameAt === null ? null : Math.max(0, performance.now() - camera.frameAt),
      inferenceFps: camera.inferenceFps, error: camera.error,
      preview: <CameraSurface key={camera.id} camera={camera} equipment={session.config.equipment}
        zones={session.config.zones.filter((zone) => zone.cameraId === camera.id)}
        editing={session.selectedCameraId === camera.id} selectedEquipmentId={session.selectedEquipmentId}
        onRequestAddEquipment={() => {
          session.setupOpen = true;
          session.selectedCameraId = camera.id;
          session.notify();
          window.dispatchEvent(new CustomEvent('gymflow:add-equipment', { detail: camera.id }));
        }}
        onDraw={(rect) => {
          const equipmentId = session.selectedEquipmentId;
          if (!equipmentId) return;
          const existing = session.config.zones.find((zone) => zone.cameraId === camera.id && zone.equipmentId === equipmentId);
          session.saveZone({ id: existing?.id ?? `Z-${crypto.randomUUID()}`, cameraId: camera.id, equipmentId, rect, enabled: true });
        }} />,
    })),
    utilization: session.utilization, events: session.events, setup: <OwnerSetup session={session} />, memberInvite: <MemberPairing urls={session.memberUrls} />, error: session.error ?? session.storageWarning,
    onAddCamera: () => showSetup(), onRemoveCamera: (id) => session.stopCamera(id), onEditZones: showSetup,
    onSelectEquipment: (id) => { session.selectedEquipmentId = id; showSetup(); },
    onManualReport: (id, status) => session.report(id, status),
    onReset: () => session.reset(),
  };
}
