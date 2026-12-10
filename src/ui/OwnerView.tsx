import type { OwnerViewProps } from '../../shared/views.js';

/** Presentational entry point for Antigravity; production wiring belongs to src/app. */
export function OwnerView(props: OwnerViewProps) {
  return <section><h1>{props.gymName} · owner</h1>
    <p>Foundation presentation seam · {props.connection} · {props.mode}</p>
    <p>{props.machines.length} unique equipment IDs supplied.</p>
    {props.error && <p role="alert">{props.error}</p>}
    {props.setup}
    {props.cameras.map((camera) => <section key={camera.id}><h2>{camera.name}</h2>{camera.preview}</section>)}
  </section>;
}
