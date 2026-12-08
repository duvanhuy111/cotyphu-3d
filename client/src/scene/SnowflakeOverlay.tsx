import { useEffect, useRef } from 'react';

const ARMS = 5;
const SPRITE = 96;

/** Vẽ sẵn 1 bông tuyết 5 cánh (có nhánh phụ) lên canvas nhỏ */
function makeFlakeSprite(variant: number) {
  const c = document.createElement('canvas');
  c.width = c.height = SPRITE;
  const g = c.getContext('2d')!;
  const R = SPRITE * 0.4;
  g.translate(SPRITE / 2, SPRITE / 2);
  g.strokeStyle = '#ffffff';
  g.lineCap = 'round';
  g.shadowColor = 'rgba(186, 220, 255, 0.95)';
  g.shadowBlur = 6;
  g.lineWidth = SPRITE * 0.045;

  for (let k = 0; k < ARMS; k++) {
    g.save();
    g.rotate((k / ARMS) * Math.PI * 2);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -R);
    // nhánh phụ chữ V trên mỗi cánh
    const branches = variant === 2 ? [0.4, 0.62, 0.82] : [0.45, 0.72];
    branches.forEach((f, j) => {
      const len = R * (variant === 1 ? 0.32 : 0.26) * (1 - j * 0.22);
      g.moveTo(0, -R * f);
      g.lineTo(-len * 0.75, -R * f - len * 0.75);
      g.moveTo(0, -R * f);
      g.lineTo(len * 0.75, -R * f - len * 0.75);
    });
    g.stroke();
    g.restore();
  }
  // tâm bông tuyết
  g.beginPath();
  g.arc(0, 0, SPRITE * 0.05, 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
  return c;
}

interface Flake {
  x: number;
  y: number;
  size: number;
  vy: number;
  sway: number;
  phase: number;
  rot: number;
  vr: number;
  alpha: number;
  sprite: number;
}

/**
 * Bông tuyết 5 cánh rơi nhẹ phủ lên màn chơi. Thưa, chậm, không bắt sự kiện chạm.
 */
export function SnowflakeOverlay() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprites = [0, 1, 2].map(makeFlakeSprite);
    let w = 0;
    let h = 0;
    let flakes: Flake[] = [];

    const spawn = (anywhere: boolean): Flake => {
      const size = 9 + Math.random() * 15;
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -size - Math.random() * 40,
        size,
        vy: 14 + size * 1.1 + Math.random() * 10, // px/giây — rơi chậm
        sway: 10 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.6,
        alpha: 0.45 + Math.random() * 0.45,
        sprite: Math.floor(Math.random() * sprites.length),
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // mật độ thưa: ~1 bông / 38.000 px², tối đa 45
      const target = Math.max(14, Math.min(45, Math.round((w * h) / 38000)));
      while (flakes.length < target) flakes.push(spawn(true));
      if (flakes.length > target) flakes = flakes.slice(0, target);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.rot += f.vr * dt;
        if (f.y > h + f.size) flakes[i] = spawn(false);
        const x = f.x + Math.sin(t * 0.6 + f.phase) * f.sway;
        ctx.save();
        ctx.globalAlpha = f.alpha;
        ctx.translate(x, f.y);
        ctx.rotate(f.rot);
        ctx.drawImage(sprites[f.sprite], -f.size, -f.size, f.size * 2, f.size * 2);
        ctx.restore();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden />;
}
