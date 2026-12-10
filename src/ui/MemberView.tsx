import type { MemberViewProps } from '../../shared/views.js';

/** Presentation only. All future actions must invoke the typed callbacks. */
export function MemberView(props: MemberViewProps) {
  return <section><h1>{props.gymName} · member</h1>
    <p>Foundation presentation seam · {props.connection} · {props.mode}</p>
    <p>{props.plan ? props.plan.name : 'No workout created.'}</p>
    {props.error && <p role="alert">{props.error}</p>}
  </section>;
}
