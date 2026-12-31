import { useEffect, useRef, useState } from 'react';
import type { GameMode, MatchFormat } from '../../shared/protocol.ts';

export type LocalPlayerId = 1 | 2;

interface UnifiedPadProps {
  label: string;
  accent: 'red' | 'blue';
  hasBall: boolean;
  isShootout: boolean;
  padSize: number;
  showPassButton: boolean;
  showSwitchButton: boolean;
  onMove: (x: number, z: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onShoot: (power: number) => void;
  onTackle: () => void;
  onPass: () => void;
  onSwitch: () => void;
}

const DEADZONE = 6;
const SPRINT_THRESHOLD = 0.78;
const TAP_MAX_MS = 250;
const TAP_MAX_DIST = 14;

function UnifiedControlPad({
  label,
  accent,
  hasBall,
  isShootout,
  padSize,
  showPassButton,
  showSwitchButton,
  onMove,
  onSprintChange,
  onShoot,
  onTackle,
  onPass,
  onSwitch,
}: UnifiedPadProps) {
  const maxRadius = Math.round(padSize * 0.38);
  const ringR = Math.round(padSize * 0.465);
  const ringCirc = 2 * Math.PI * ringR;
  const center = padSize / 2;
  const knobSize = Math.round(padSize * 0.42);

  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const startTimeRef = useRef(0);
  const maxDragRef = useRef(0);
  const lastRatioRef = useRef(0);
  const sprintingRef = useRef(false);
  const hasBallOnReleaseRef = useRef(hasBall);
  hasBallOnReleaseRef.current = hasBall;

  const [knob, setKnob] = useState({ x: 0, y: 0, ratio: 0, active: false });

  const updatePointer = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const rawDist = Math.hypot(dx, dy);
    if (rawDist > maxDragRef.current) maxDragRef.current = rawDist;

    let dist = rawDist;
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
      dist = maxRadius;
    }

    const ratio = dist < DEADZONE ? 0 : dist / maxRadius;
    lastRatioRef.current = ratio;
    setKnob({ x: dx, y: dy, ratio, active: true });

    const normX = dist < DEADZONE ? 0 : dx / maxRadius;
    const normZ = dist < DEADZONE ? 0 : dy / maxRadius;
    onMove(normX, normZ);

    const shouldSprint = ratio >= SPRINT_THRESHOLD;
    if (shouldSprint !== sprintingRef.current) {
      sprintingRef.current = shouldSprint;
      onSprintChange(shouldSprint);
    }
  };

  const handleRelease = () => {
    if (activePointerId.current === null) return;
    const elapsedMs = performance.now() - startTimeRef.current;
    const isTap = elapsedMs <= TAP_MAX_MS && maxDragRef.current <= TAP_MAX_DIST;
    const dragRatio = lastRatioRef.current;

    activePointerId.current = null;
    maxDragRef.current = 0;
    lastRatioRef.current = 0;
    setKnob({ x: 0, y: 0, ratio: 0, active: false });

    if (sprintingRef.current) {
      sprintingRef.current = false;
      onSprintChange(false);
    }

    if (hasBallOnReleaseRef.current) {
      const power = isTap ? 0.78 : Math.min(1, 0.42 + dragRatio * 0.58);
      onShoot(power);
    } else if (isTap) {
      onTackle();
    }

    onMove(0, 0);
  };

  const accentStroke = accent === 'red' ? '#ef4444' : '#3b82f6';
  const powerRatio = knob.active && hasBall ? Math.max(0.28, knob.ratio) : 0;
  const ringColor =
    powerRatio > 0.78 ? '#ef4444' : powerRatio > 0.45 ? '#f59e0b' : accentStroke;
  const dashOffset = ringCirc * (1 - powerRatio);

  const knobBg = knob.active
    ? hasBall
      ? powerRatio > 0.78
        ? 'bg-red-500 border-yellow-200 text-white'
        : 'bg-amber-400 border-white text-slate-950'
      : accent === 'red'
        ? 'bg-red-500/90 border-white/80 text-white'
        : 'bg-blue-500/90 border-white/80 text-white'
    : hasBall
      ? 'bg-amber-500/85 border-amber-200/80 text-slate-950'
      : accent === 'red'
        ? 'bg-red-600/45 border-red-300/60 text-white'
        : 'bg-blue-600/45 border-blue-300/60 text-white';

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1.5 select-none touch-none">
      {(showPassButton || showSwitchButton) && (
        <div className="flex items-center gap-1.5">
          {showPassButton && (
            <button
              type="button"
              className="rounded-md border border-white/20 bg-[#0c141f]/82 px-2.5 py-1 text-[10px] font-bold text-sky-200 active:bg-sky-500/35 touch-none"
              onPointerDown={(e) => {
                e.preventDefault();
                onPass();
              }}
            >
              CHUYỀN
            </button>
          )}
          {showSwitchButton && (
            <button
              type="button"
              className="rounded-md border border-white/20 bg-[#0c141f]/82 px-2.5 py-1 text-[10px] font-bold text-slate-200 active:bg-white/20 touch-none"
              onPointerDown={(e) => {
                e.preventDefault();
                onSwitch();
              }}
            >
              ĐỔI
            </button>
          )}
        </div>
      )}

      <div
        ref={baseRef}
        role="button"
        aria-label={`Điều khiển di chuyển và sút cho ${label}`}
        className="relative rounded-full bg-[#0c141f]/58 border border-white/18 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none shadow-lg"
        style={{ width: padSize, height: padSize }}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          activePointerId.current = e.pointerId;
          startTimeRef.current = performance.now();
          maxDragRef.current = 0;
          lastRatioRef.current = 0;
          updatePointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          e.preventDefault();
          updatePointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current === e.pointerId) handleRelease();
        }}
        onPointerCancel={(e) => {
          if (activePointerId.current === e.pointerId) handleRelease();
        }}
      >
        <div className="absolute inset-x-3 top-1/2 h-px bg-white/12 -translate-y-1/2 pointer-events-none" />
        <div className="absolute inset-y-3 left-1/2 w-px bg-white/12 -translate-x-1/2 pointer-events-none" />

        <svg
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          viewBox={`0 0 ${padSize} ${padSize}`}
        >
          <circle
            cx={center}
            cy={center}
            r={ringR}
            fill="none"
            stroke={accentStroke}
            strokeOpacity={0.38}
            strokeWidth={3}
          />
          {powerRatio > 0 && (
            <circle
              cx={center}
              cy={center}
              r={ringR}
              fill="none"
              stroke={ringColor}
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={dashOffset}
            />
          )}
        </svg>

        <div
          className={`rounded-full border-2 flex flex-col items-center justify-center transition-colors pointer-events-none shadow ${knobBg}`}
          style={{
            width: knobSize,
            height: knobSize,
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        >
          <span className="text-[10px] font-extrabold tracking-wide leading-none">
            {hasBall ? 'SÚT' : isShootout ? 'CẢN' : label}
          </span>
          {!hasBall && (
            <span className="text-[7px] font-semibold opacity-80 leading-none mt-0.5">
              {isShootout ? 'T / P' : 'CHẠY'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

interface MobileControlsProps {
  mode: GameMode;
  format: MatchFormat;
  isShootout: boolean;
  p1HasBall: boolean;
  p2HasBall: boolean;
  onMove: (player: LocalPlayerId, x: number, z: number) => void;
  onSprintChange: (player: LocalPlayerId, sprinting: boolean) => void;
  onShoot: (player: LocalPlayerId, power: number) => void;
  onTackle: (player: LocalPlayerId) => void;
  onPass: (player: LocalPlayerId) => void;
  onSwitch: (player: LocalPlayerId) => void;
}

function useViewportShape() {
  const read = () => {
    if (typeof window === 'undefined') {
      return { width: 390, height: 844, isLandscape: false, isShortLandscape: false };
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isLandscape = w > h;
    return {
      width: w,
      height: h,
      isLandscape,
      isShortLandscape: isLandscape && h < 520,
    };
  };
  const [shape, setShape] = useState(read);
  useEffect(() => {
    const onChange = () => setShape(read());
    window.addEventListener('resize', onChange);
    window.addEventListener('orientationchange', onChange);
    return () => {
      window.removeEventListener('resize', onChange);
      window.removeEventListener('orientationchange', onChange);
    };
  }, []);
  return shape;
}

export function MobileControls({
  mode,
  format,
  isShootout,
  p1HasBall,
  p2HasBall,
  onMove,
  onSprintChange,
  onShoot,
  onTackle,
  onPass,
  onSwitch,
}: MobileControlsProps) {
  const vp = useViewportShape();
  const showPassButton = !isShootout && format !== '1v1';
  const showSwitchButton = !isShootout && format !== '1v1' && mode !== 'local2p';

  // Responsive pad sizing tuned for both narrow portrait & short landscape phones
  const padSize = vp.isShortLandscape
    ? Math.max(88, Math.min(104, Math.round(vp.height * 0.255)))
    : vp.width < 390
      ? 96
      : mode === 'local2p'
        ? 104
        : 116;

  if (mode === 'local2p') {
    return (
      <div
        className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-between pointer-events-none select-none"
        style={{
          touchAction: 'none',
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        }}
      >
        <UnifiedControlPad
          label="P1"
          accent="red"
          hasBall={p1HasBall}
          isShootout={isShootout}
          padSize={padSize}
          showPassButton={showPassButton}
          showSwitchButton={false}
          onMove={(x, z) => onMove(1, x, z)}
          onSprintChange={(s) => onSprintChange(1, s)}
          onShoot={(pow) => onShoot(1, pow)}
          onTackle={() => onTackle(1)}
          onPass={() => onPass(1)}
          onSwitch={() => onSwitch(1)}
        />
        <UnifiedControlPad
          label="P2"
          accent="blue"
          hasBall={p2HasBall}
          isShootout={isShootout}
          padSize={padSize}
          showPassButton={showPassButton}
          showSwitchButton={false}
          onMove={(x, z) => onMove(2, x, z)}
          onSprintChange={(s) => onSprintChange(2, s)}
          onShoot={(pow) => onShoot(2, pow)}
          onTackle={() => onTackle(2)}
          onPass={() => onPass(2)}
          onSwitch={() => onSwitch(2)}
        />
      </div>
    );
  }

  // Ergonomic two-thumb layout on landscape phones (joystick left, action buttons right)
  if (vp.isLandscape) {
    return (
      <div
        className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-between pointer-events-none select-none"
        style={{
          touchAction: 'none',
          paddingBottom: 'max(0.7rem, env(safe-area-inset-bottom))',
          paddingLeft: 'max(0.9rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.9rem, env(safe-area-inset-right))',
        }}
      >
        <UnifiedControlPad
          label="P1"
          accent="red"
          hasBall={p1HasBall}
          isShootout={isShootout}
          padSize={padSize}
          showPassButton={false}
          showSwitchButton={false}
          onMove={(x, z) => onMove(1, x, z)}
          onSprintChange={(s) => onSprintChange(1, s)}
          onShoot={(pow) => onShoot(1, pow)}
          onTackle={() => onTackle(1)}
          onPass={() => onPass(1)}
          onSwitch={() => onSwitch(1)}
        />

        <div className="pointer-events-auto flex items-end gap-2 touch-none">
          <div className="flex flex-col gap-1.5">
            {showSwitchButton && (
              <button
                type="button"
                className="rounded-lg border border-white/20 bg-[#0c141f]/80 px-3.5 py-2 text-[11px] font-bold text-slate-200 active:bg-white/20 touch-none"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onSwitch(1);
                }}
              >
                ĐỔI
              </button>
            )}
            {showPassButton && (
              <button
                type="button"
                className="rounded-lg border border-sky-300/35 bg-sky-600/35 px-3.5 py-2.5 text-[11px] font-bold text-sky-100 active:bg-sky-500/60 touch-none"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onPass(1);
                }}
              >
                CHUYỀN
              </button>
            )}
          </div>
          <button
            type="button"
            className={`w-16 h-16 rounded-full border-2 font-display text-sm font-extrabold tracking-wider shadow-lg active:scale-95 transition-transform touch-none ${
              p1HasBall
                ? 'bg-amber-500/90 border-amber-200 text-slate-950'
                : 'bg-red-600/65 border-red-300/75 text-white'
            }`}
            onPointerDown={(e) => {
              e.preventDefault();
              if (p1HasBall || isShootout) onShoot(1, 0.85);
              else onTackle(1);
            }}
          >
            {p1HasBall || isShootout ? 'SÚT' : 'XOẠC'}
          </button>
        </div>
      </div>
    );
  }

  // Portrait 1P: centered thumb pad with safe-area clearance & compact secondary buttons above
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-center pointer-events-none select-none"
      style={{
        touchAction: 'none',
        paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      <UnifiedControlPad
        label="P1"
        accent="red"
        hasBall={p1HasBall}
        isShootout={isShootout}
        padSize={padSize}
        showPassButton={showPassButton}
        showSwitchButton={showSwitchButton}
        onMove={(x, z) => onMove(1, x, z)}
        onSprintChange={(s) => onSprintChange(1, s)}
        onShoot={(pow) => onShoot(1, pow)}
        onTackle={() => onTackle(1)}
        onPass={() => onPass(1)}
        onSwitch={() => onSwitch(1)}
      />
    </div>
  );
}
