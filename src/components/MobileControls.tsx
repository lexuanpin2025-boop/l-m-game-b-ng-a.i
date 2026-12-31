import { useRef, useState } from 'react';
import type { GameMode, MatchFormat } from '../../shared/protocol.ts';

export type LocalPlayerId = 1 | 2;

interface UnifiedPadProps {
  label: string;
  accent: 'red' | 'blue';
  hasBall: boolean;
  isShootout: boolean;
  showPassButton: boolean;
  showSwitchButton: boolean;
  onMove: (x: number, z: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onShoot: (power: number) => void;
  onTackle: () => void;
  onPass: () => void;
  onSwitch: () => void;
}

const MAX_RADIUS = 44;
const DEADZONE = 6;
const SPRINT_THRESHOLD = 0.78;
const TAP_MAX_MS = 250;
const TAP_MAX_DIST = 14;
const RING_R = 54;
const RING_CIRC = 2 * Math.PI * RING_R;

function UnifiedControlPad({
  label,
  accent,
  hasBall,
  isShootout,
  showPassButton,
  showSwitchButton,
  onMove,
  onSprintChange,
  onShoot,
  onTackle,
  onPass,
  onSwitch,
}: UnifiedPadProps) {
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
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS;
      dy = (dy / dist) * MAX_RADIUS;
      dist = MAX_RADIUS;
    }

    const ratio = dist < DEADZONE ? 0 : dist / MAX_RADIUS;
    lastRatioRef.current = ratio;
    setKnob({ x: dx, y: dy, ratio, active: true });

    const normX = dist < DEADZONE ? 0 : dx / MAX_RADIUS;
    const normZ = dist < DEADZONE ? 0 : dy / MAX_RADIUS;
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
  const dashOffset = RING_CIRC * (1 - powerRatio);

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
        className="relative w-[116px] h-[116px] rounded-full bg-[#0c141f]/58 border border-white/18 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none shadow-lg"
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
        <div className="absolute inset-x-3.5 top-1/2 h-px bg-white/12 -translate-y-1/2 pointer-events-none" />
        <div className="absolute inset-y-3.5 left-1/2 w-px bg-white/12 -translate-x-1/2 pointer-events-none" />

        <svg
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          viewBox="0 0 116 116"
        >
          <circle
            cx="58"
            cy="58"
            r={RING_R}
            fill="none"
            stroke={accentStroke}
            strokeOpacity={0.38}
            strokeWidth={3}
          />
          {powerRatio > 0 && (
            <circle
              cx="58"
              cy="58"
              r={RING_R}
              fill="none"
              stroke={ringColor}
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray={RING_CIRC}
              strokeDashoffset={dashOffset}
            />
          )}
        </svg>

        <div
          className={`w-12 h-12 rounded-full border-2 flex flex-col items-center justify-center transition-colors pointer-events-none shadow ${knobBg}`}
          style={{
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
  const showPassButton = !isShootout && format !== '1v1';
  const showSwitchButton = !isShootout && format !== '1v1' && mode !== 'local2p';

  if (mode === 'local2p') {
    return (
      <div
        className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-4 sm:px-8 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pointer-events-none select-none"
        style={{ touchAction: 'none' }}
      >
        <UnifiedControlPad
          label="P1"
          accent="red"
          hasBall={p1HasBall}
          isShootout={isShootout}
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

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pointer-events-none select-none"
      style={{ touchAction: 'none' }}
    >
      <UnifiedControlPad
        label="P1"
        accent="red"
        hasBall={p1HasBall}
        isShootout={isShootout}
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
