'use client';
import StageView from './StageView';

// The event's gear on the stage, to look at. It's picked in GearPicker, on the same drawing.
export default function EventSetupFigure({ items }) {
  return items.length ? <StageView rows={items.map((i) => ({ ...i, qty: i.quantity }))} /> : null;
}
