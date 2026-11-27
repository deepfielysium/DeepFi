'use client';

import { useEffect, useRef } from 'react';
import { MODELS, bounds, drawVoxels } from '@/lib/voxel';

export type Model = keyof typeof MODELS;

// A small static voxel sprite, drawn once at native pixel size and scaled up by
// a whole number so it fits `box` (px) and stays crisp.
export default function VoxelArt({ model, box, size = 4 }: { model: Model; box: number; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const voxels = MODELS[model];
  const b = bounds(voxels, size);
  const scale = Math.max(1, Math.floor(box / Math.max(b.width, b.height)));

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    drawVoxels(ctx, voxels, size, -b.minX, -b.minY);
  }, [voxels, size, b.minX, b.minY]);

  return (
    <canvas
      ref={ref}
      className="voxel"
      width={b.width}
      height={b.height}
      style={{ width: b.width * scale, height: b.height * scale }}
      aria-hidden="true"
    />
  );
}
