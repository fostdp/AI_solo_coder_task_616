import { useEffect, useRef } from 'react';
import { useSimulationStore } from '../store/useSimulationStore';
import { Bubble, Arc } from '../types';

interface ParticleSystem {
  bubbles: Bubble[];
  arcs: Arc[];
  nextBubbleId: number;
  nextArcId: number;
}

export default function CellCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const particlesRef = useRef<ParticleSystem>({
    bubbles: [],
    arcs: [],
    nextBubbleId: 0,
    nextArcId: 0,
  });

  const {
    currentDensity,
    criticalCurrentDensity,
    bubbleCoverage,
    isAnodeEffect,
    isRunning,
    anodeGap,
    update,
    addVoltagePoint,
  } = useSimulationStore();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * window.devicePixelRatio;
      canvas.height = rect.height * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const animate = (timestamp: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = timestamp;
      const deltaTime = timestamp - lastTimeRef.current;
      lastTimeRef.current = timestamp;

      if (isRunning) {
        update(deltaTime);
        if (Math.random() < 0.1) {
          addVoltagePoint(useSimulationStore.getState().cellVoltage);
        }
      }

      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;

      ctx.clearRect(0, 0, width, height);
      drawBackground(ctx, width, height);

      const cellX = width * 0.1;
      const cellY = height * 0.15;
      const cellWidth = width * 0.8;
      const cellHeight = height * 0.7;

      drawCell(ctx, cellX, cellY, cellWidth, cellHeight);

      const cathodeY = cellY + cellHeight * 0.15;
      const baseAnodeY = cellY + cellHeight * 0.85;
      const gapOffset = (anodeGap - 0.15) * cellHeight * 0.5;
      const anodeY = baseAnodeY + gapOffset;
      const electrodeWidth = cellWidth * 0.7;
      const electrodeHeight = cellHeight * 0.08;
      const electrodeX = cellX + (cellWidth - electrodeWidth) / 2;

      drawCathode(ctx, electrodeX, cathodeY, electrodeWidth, electrodeHeight);
      drawAnode(ctx, electrodeX, anodeY, electrodeWidth, electrodeHeight);
      drawMoltenSalt(ctx, cellX, cellY + cellHeight * 0.25, cellWidth, cellHeight * 0.55);

      const particles = particlesRef.current;

      if (isRunning) {
        updateBubbles(
          particles,
          electrodeX,
          anodeY,
          electrodeWidth,
          cellY + cellHeight * 0.25,
          bubbleCoverage,
          currentDensity / criticalCurrentDensity,
          deltaTime
        );

        if (isAnodeEffect) {
          updateArcs(
            particles,
            electrodeX,
            electrodeX + electrodeWidth,
            cathodeY + electrodeHeight,
            anodeY,
            deltaTime
          );
        } else {
          particles.arcs = [];
        }
      }

      drawBubbles(ctx, particles.bubbles);
      if (isAnodeEffect) {
        drawArcs(ctx, particles.arcs);
      }

      drawLabels(
        ctx,
        cellX,
        cellY,
        cellWidth,
        cellHeight,
        cathodeY,
        anodeY,
        electrodeHeight,
        isAnodeEffect
      );

      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      cancelAnimationFrame(animationRef.current);
    };
  }, [isRunning, update, addVoltagePoint, bubbleCoverage, currentDensity, criticalCurrentDensity, isAnodeEffect]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full"
      style={{ background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)' }}
    />
  );
}

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#0f172a');
  gradient.addColorStop(1, '#1e293b');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number
) {
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 4;
  ctx.strokeRect(x, y, width, height);

  ctx.fillStyle = 'rgba(30, 41, 59, 0.8)';
  ctx.fillRect(x, y, width, height);
}

function drawCathode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const gradient = ctx.createLinearGradient(x, y, x, y + height);
  gradient.addColorStop(0, '#64748b');
  gradient.addColorStop(0.5, '#94a3b8');
  gradient.addColorStop(1, '#475569');
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, width, height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, width, height);

  ctx.fillStyle = '#334155';
  ctx.fillRect(x + width * 0.1, y - height * 0.6, width * 0.08, height * 0.6);
  ctx.fillRect(x + width * 0.45, y - height * 0.6, width * 0.1, height * 0.6);
  ctx.fillRect(x + width * 0.82, y - height * 0.6, width * 0.08, height * 0.6);
}

function drawAnode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const gradient = ctx.createLinearGradient(x, y, x, y + height);
  gradient.addColorStop(0, '#374151');
  gradient.addColorStop(0.5, '#52525b');
  gradient.addColorStop(1, '#27272a');
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, width, height);

  ctx.strokeStyle = '#71717a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, width, height);

  ctx.fillStyle = '#52525b';
  ctx.fillRect(x + width * 0.15, y + height, width * 0.1, height * 0.5);
  ctx.fillRect(x + width * 0.45, y + height, width * 0.1, height * 0.5);
  ctx.fillRect(x + width * 0.75, y + height, width * 0.1, height * 0.5);
}

function drawMoltenSalt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const gradient = ctx.createLinearGradient(x, y, x, y + height);
  gradient.addColorStop(0, 'rgba(251, 146, 60, 0.3)');
  gradient.addColorStop(0.3, 'rgba(249, 115, 22, 0.4)');
  gradient.addColorStop(0.7, 'rgba(234, 88, 12, 0.5)');
  gradient.addColorStop(1, 'rgba(194, 65, 12, 0.4)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, width, height);

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    const waveY = y + (height / 5) * i + 10;
    ctx.beginPath();
    ctx.moveTo(x, waveY);
    for (let wx = x; wx <= x + width; wx += 10) {
      const offset = Math.sin((wx + Date.now() * 0.002 + i * 50) * 0.02) * 3;
      ctx.lineTo(wx, waveY + offset);
    }
    ctx.stroke();
  }
}

function updateBubbles(
  particles: ParticleSystem,
  anodeX: number,
  anodeY: number,
  anodeWidth: number,
  topY: number,
  coverage: number,
  intensity: number,
  deltaTime: number
) {
  const spawnRate = intensity * coverage * 0.5;
  if (Math.random() < spawnRate) {
    const bubble: Bubble = {
      id: particles.nextBubbleId++,
      x: anodeX + Math.random() * anodeWidth,
      y: anodeY - 5,
      radius: 3 + Math.random() * 8 * intensity,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -0.5 - Math.random() * 0.5,
      life: 0,
      maxLife: 1500 + Math.random() * 2000,
    };
    particles.bubbles.push(bubble);
  }

  particles.bubbles = particles.bubbles.filter((bubble) => {
    bubble.life += deltaTime;
    bubble.x += bubble.vx + Math.sin(bubble.life * 0.005) * 0.2;
    bubble.y += bubble.vy;

    if (bubble.y < topY + bubble.radius) {
      bubble.y = topY + bubble.radius;
      bubble.vy = 0;
      bubble.vx *= 0.95;
    }

    return bubble.life < bubble.maxLife && bubble.y > topY - 10;
  });

  const maxBubbles = Math.floor(coverage * 80);
  if (particles.bubbles.length > maxBubbles) {
    particles.bubbles = particles.bubbles.slice(-maxBubbles);
  }
}

function drawBubbles(ctx: CanvasRenderingContext2D, bubbles: Bubble[]) {
  bubbles.forEach((bubble) => {
    const alpha = Math.max(0, 1 - bubble.life / bubble.maxLife);

    ctx.beginPath();
    ctx.arc(bubble.x, bubble.y, bubble.radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.3})`;
    ctx.fill();

    ctx.strokeStyle = `rgba(200, 230, 255, ${alpha * 0.6})`;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(
      bubble.x - bubble.radius * 0.3,
      bubble.y - bubble.radius * 0.3,
      bubble.radius * 0.2,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.8})`;
    ctx.fill();
  });
}

function updateArcs(
  particles: ParticleSystem,
  minX: number,
  maxX: number,
  topY: number,
  bottomY: number,
  deltaTime: number
) {
  if (Math.random() < 0.3) {
    const arc: Arc = {
      id: particles.nextArcId++,
      x: minX + Math.random() * (maxX - minX),
      y: bottomY - 20 + Math.random() * 40,
      intensity: 0.5 + Math.random() * 0.5,
      life: 0,
    };
    particles.arcs.push(arc);
  }

  particles.arcs = particles.arcs.filter((arc) => {
    arc.life += deltaTime;
    return arc.life < 150;
  });

  if (particles.arcs.length > 20) {
    particles.arcs = particles.arcs.slice(-20);
  }
}

function drawArcs(ctx: CanvasRenderingContext2D, arcs: Arc[]) {
  arcs.forEach((arc) => {
    const alpha = Math.max(0, 1 - arc.life / 150) * arc.intensity;

    const gradient = ctx.createRadialGradient(arc.x, arc.y, 0, arc.x, arc.y, 60);
    gradient.addColorStop(0, `rgba(147, 197, 253, ${alpha})`);
    gradient.addColorStop(0.3, `rgba(96, 165, 250, ${alpha * 0.7})`);
    gradient.addColorStop(0.6, `rgba(59, 130, 246, ${alpha * 0.4})`);
    gradient.addColorStop(1, 'rgba(59, 130, 246, 0)');

    ctx.beginPath();
    ctx.arc(arc.x, arc.y, 60, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    let px = arc.x;
    let py = arc.y;
    ctx.moveTo(px, py);

    for (let i = 0; i < 8; i++) {
      px += (Math.random() - 0.5) * 30;
      py -= 15 + Math.random() * 20;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  });
}

function drawLabels(
  ctx: CanvasRenderingContext2D,
  cellX: number,
  cellY: number,
  cellWidth: number,
  cellHeight: number,
  cathodeY: number,
  anodeY: number,
  electrodeHeight: number,
  isAnodeEffect: boolean
) {
  ctx.font = 'bold 14px Inter, sans-serif';
  ctx.fillStyle = '#e2e8f0';

  ctx.fillText('阴极 (Cathode)', cellX + cellWidth / 2 - 60, cathodeY - 10);
  ctx.fillText('阳极 (Anode)', cellX + cellWidth / 2 - 50, anodeY + electrodeHeight + 20);

  ctx.font = '12px Inter, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(
    '冰晶石熔盐 (Cryolite)',
    cellX + cellWidth / 2 - 70,
    cellY + cellHeight * 0.5
  );

  if (isAnodeEffect) {
    ctx.font = 'bold 16px Inter, sans-serif';
    ctx.fillStyle = '#f87171';
    ctx.fillText('⚡ 阳极效应 Anode Effect', cellX + 10, cellY + 25);
  }
}
