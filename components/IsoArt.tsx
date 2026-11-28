import { figure } from '@/lib/iso/figures.mjs';

export type Model = 'agent' | 'hourglass' | 'coins' | 'lock' | 'vault' | 'ramp' | 'report' | 'book' | 'terminal' | 'burn' | 'pie' | 'gpu';

// A static isometric figure; `box` is its longest side in px. The SVG comes from our own geometry module.
export default function IsoArt({ model, box, theme = 'light' }: { model: Model; box: number; theme?: 'light' | 'dark' }) {
  const f = figure(model);
  const s = box / Math.max(f.w, f.h);
  return <span className="iso iso-art" data-theme={theme} style={{ width: f.w * s, height: f.h * s }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: f.svg }} />;
}
