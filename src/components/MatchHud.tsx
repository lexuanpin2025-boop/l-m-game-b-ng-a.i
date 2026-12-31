import {
  Pause,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CameraPreset, LightingPreset, ShootoutOutcome } from '../../shared/protocol.ts';
import type { HudSnapshot } from '../game/engine.ts';
import { MobileControls, type LocalPlayerId } from './MobileControls.tsx';
import { TeamBadge, type TeamBadgeProps } from './TeamBadge.tsx';

interface MatchHudProps {
  hud: HudSnapshot;
  lighting: LightingPreset;
  cameraPreset: CameraPreset;
  dockOpen: boolean;
  isTouch: boolean;
  paused: boolean;
  roomCode: string | null;
  pingMs: number;
  homeLabel?: string;
  awayLabel?: string;
  homeBadge?: Omit<TeamBadgeProps, 'size' | 'className'> | null;
  awayBadge?: Omit<TeamBadgeProps, 'size' | 'className'> | null;
  roundLabel?: string | null;
  onToggleDock: () => void;
  onLightingChange: (preset: LightingPreset) => void;
  onCameraChange: (preset: CameraPreset) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onPlayerMove: (player: LocalPlayerId, x: number, z: number) => void;
  onPlayerSprintChange: (player: LocalPlayerId, sprinting: boolean) => void;
  onPlayerShoot: (player: LocalPlayerId, power: number) => void;
  onPlayerTackle: (player: LocalPlayerId) => void;
  onPlayerPass: (player: LocalPlayerId) => void;
  onPlayerSwitch: (player: LocalPlayerId) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex items-center justify-center rounded border border-white/25 bg-[#121d2b] px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-100 leading-none">
      {children}
    </kbd>
  );
}

function PenaltyDots({ kicks }: { kicks: ShootoutOutcome[] }) {
  const total = Math.max(5, kicks.length);
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: total }).map((_, i) => {
        const res = kicks[i];
        return (
          <span
            key={i}
            className={`w-2.5 h-2.5 rounded-full border ${
              res === 'goal'
                ? 'bg-emerald-400 border-emerald-200'
                : res === 'saved' || res === 'miss'
                  ? 'bg-red-500 border-red-300'
                  : 'bg-transparent border-white/35'
            }`}
          />
        );
      })}
    </div>
  );
}

export function MatchHud({
  hud,
  lighting,
  cameraPreset,
  dockOpen,
  isTouch,
  paused,
  roomCode,
  pingMs,
  homeLabel = 'ĐỎ',
  awayLabel = 'XANH',
  homeBadge = null,
  awayBadge = null,
  roundLabel = null,
  onToggleDock,
  onLightingChange,
  onCameraChange,
  onToggleMute,
  onPause,
  onPlayerMove,
  onPlayerSprintChange,
  onPlayerShoot,
  onPlayerTackle,
  onPlayerPass,
  onPlayerSwitch,
}: MatchHudProps) {
  const showTouchControls = isTouch && !paused && hud.phase !== 'fulltime';
  const is2p = hud.mode === 'local2p';
  const isTeamMode = hud.format !== '1v1';
  const so = hud.shootout;
  const cameraLabel: Record<CameraPreset, string> = {
    broadcast: 'TV',
    pro: 'Cận',
    tactical: 'Cao',
  };
  const lightingLabel: Record<LightingPreset, string> = {
    dusk: 'Hoàng hôn',
    day: 'Ngày',
    night: 'Đêm',
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
      {/* Top Broadcast Scorebug Bar */}
      <div
        className="flex flex-col gap-1 sm:gap-1.5"
        style={{
          paddingTop: 'max(0.45rem, env(safe-area-inset-top))',
          paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
        }}
      >
        <div className="flex items-start justify-between gap-1.5">
          {/* Top-left quiet format & room info */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-200/90 font-medium tabular-nums min-w-[120px] hud-compact-hide">
            <span className="rounded bg-[#0d1520]/85 border border-white/12 px-2.5 py-1 whitespace-nowrap">
              {roomCode
                ? `${hud.format} · ${roomCode} · ${pingMs > 0 ? `${pingMs} ms` : 'Trực tiếp'}`
                : roundLabel
                  ? `${roundLabel} · ${hud.format}`
                  : is2p
                    ? `2P · ${hud.format} + TM`
                    : `${hud.format} + TM AI`}
            </span>
          </div>

          {/* Center TV Scorebug */}
          <div className="mx-auto flex items-center rounded-md border border-white/15 bg-[#0c141f]/90 shadow-lg overflow-hidden max-w-full">
            <div className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-0.5 sm:py-1.5 bg-red-700/90">
              {homeBadge && <TeamBadge {...homeBadge} size={16} />}
              <span className="font-display text-[11px] sm:text-sm font-bold tracking-wider text-white truncate max-w-[44px] sm:max-w-none">{homeLabel}</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-0.5 sm:py-1 font-display text-lg sm:text-2xl font-extrabold text-white tabular-nums tracking-tight leading-none">
              <span>{hud.homeScore}</span>
              <span className="text-slate-500 text-sm sm:text-lg">:</span>
              <span>{hud.awayScore}</span>
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-0.5 sm:py-1.5 bg-blue-700/90">
              <span className="font-display text-[11px] sm:text-sm font-bold tracking-wider text-white truncate max-w-[44px] sm:max-w-none">{awayLabel}</span>
              {awayBadge && <TeamBadge {...awayBadge} size={16} />}
            </div>
            <div className="px-2 sm:px-3.5 py-0.5 sm:py-1.5 border-l border-white/12 font-display text-sm sm:text-lg font-bold text-amber-400 tabular-nums leading-none">
              {hud.phase === 'shootout'
                ? 'PEN'
                : hud.mode === 'practice'
                  ? 'TẬP'
                  : formatClock(hud.timeRemaining)}
            </div>
          </div>

          {/* Top-right compact icon controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto sm:min-w-[120px] justify-end shrink-0">
            {!isTouch && (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleDock();
                }}
                className={`p-2 rounded-md border transition-colors ${
                  dockOpen
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                    : 'border-white/12 bg-[#0c141f]/88 text-slate-200 hover:text-white hover:bg-[#162233]'
                }`}
                aria-label={dockOpen ? 'Ẩn cài đặt' : 'Hiện cài đặt'}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="p-2 rounded-md border border-white/12 bg-[#0c141f]/88 text-slate-200 hover:text-white hover:bg-[#162233] transition-colors"
              aria-label={hud.muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="p-2 rounded-md border border-white/12 bg-[#0c141f]/88 text-slate-200 hover:text-white hover:bg-[#162233] transition-colors"
              aria-label="Tạm dừng trận đấu"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Broadcast Penalty Shootout Tracker */}
        {hud.phase === 'shootout' && so && (
          <div className="mx-auto flex flex-col items-center gap-0.5 rounded-md border border-amber-400/35 bg-[#0c141f]/92 px-2.5 sm:px-4 py-1 sm:py-2 shadow-xl max-w-full">
            <div className="flex items-center gap-2.5 sm:gap-4 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-amber-400">
              <span>Đá luân lưu</span>
              <span className="text-slate-400 tabular-nums">
                {so.round > 5 ? 'Đột ngột' : `Lượt ${so.round}/5`}
              </span>
            </div>
            <div className="flex items-center gap-2 sm:gap-4">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-[10px] sm:text-[11px] font-bold text-red-400">{homeLabel}</span>
                <PenaltyDots kicks={so.homeKicks} />
                <span className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums">{so.homeScore}</span>
              </div>
              <span className="text-slate-600">–</span>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums">{so.awayScore}</span>
                <PenaltyDots kicks={so.awayKicks} />
                <span className="text-[10px] sm:text-[11px] font-bold text-blue-400">{awayLabel}</span>
              </div>
            </div>
            {so.round > 5 && (
              <div className="text-[9px] sm:text-[10px] font-semibold text-amber-300/90 text-center">
                Mỗi đội sút 1 lượt — đội nào hơn điểm sẽ thắng ngay
              </div>
            )}
          </div>
        )}

        {/* Top-right compact dropdown settings drawer */}
        {!isTouch && dockOpen && (
          <div className="ml-auto pointer-events-auto flex items-center gap-3 rounded-md border border-white/12 bg-[#0c141f]/92 px-3.5 py-2 text-xs shadow-xl">
            <div className="flex items-center gap-1">
              <span className="text-slate-400 mr-1">Góc quay</span>
              {(['broadcast', 'pro', 'tactical'] as CameraPreset[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCameraChange(c);
                  }}
                  className={`px-2 py-0.5 rounded font-medium transition-colors whitespace-nowrap ${
                    cameraPreset === c ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {cameraLabel[c]}
                </button>
              ))}
            </div>
            <div className="h-3.5 w-px bg-white/12" />
            <div className="flex items-center gap-1">
              <span className="text-slate-400 mr-1">Sân</span>
              {(['dusk', 'day', 'night'] as LightingPreset[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onLightingChange(l);
                  }}
                  className={`px-2 py-0.5 rounded font-medium transition-colors whitespace-nowrap ${
                    lighting === l ? 'bg-slate-200 text-slate-950' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {lightingLabel[l]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Compact top stamina bar on touch devices */}
        {isTouch && hud.phase !== 'shootout' && (
          <div className="flex items-center justify-between px-1">
            <div className="rounded bg-[#0c141f]/78 border border-white/10 px-2.5 py-1 min-w-[112px]">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-semibold text-white">#{hud.activePlayerNumber} {hud.activePlayerName}</span>
                <span className="text-amber-400 font-mono">
                  {roomCode ? `${hud.format} · ${roomCode}` : `${hud.format} · TM`}
                </span>
              </div>
              <div className="mt-1 h-1 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.round(hud.stamina * 100)}%`,
                    backgroundColor: hud.stamina > 0.35 ? '#f59e0b' : '#ef4444',
                  }}
                />
              </div>
            </div>
            {hud.ballSpeedKmh > 12 && (
              <div className="text-[11px] font-semibold text-amber-300 tabular-nums drop-shadow">
                {hud.ballSpeedKmh} km/h{hud.ballSpinDeg > 8 ? ` · ${hud.ballSpinDeg}°` : ''}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Center Status Banners */}
      <div className="flex-1 flex flex-col items-center justify-center px-4">
        {hud.phase === 'kickoff' && (
          <div className="font-display text-4xl sm:text-6xl font-extrabold tracking-widest text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)]">
            GIAO BÓNG
          </div>
        )}

        {hud.phase === 'shootout' && so && so.subPhase === 'result' && so.lastOutcome && (
          <div
            className={`font-display text-4xl sm:text-6xl font-extrabold tracking-widest drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)] ${
              so.lastOutcome === 'goal'
                ? 'text-emerald-400'
                : so.lastOutcome === 'saved'
                  ? 'text-amber-400'
                  : 'text-red-400'
            }`}
          >
            {so.lastOutcome === 'goal' ? 'VÀO!' : so.lastOutcome === 'saved' ? 'CẢN PHÁ!' : 'TRƯỢT!'}
          </div>
        )}

        {hud.phase === 'shootout' && so && so.subPhase === 'aim' && (
          <div className="mb-auto mt-1.5 sm:mt-3 rounded bg-[#0c141f]/86 border border-white/15 px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-slate-100 shadow-lg text-center max-w-[92vw]">
            {is2p
              ? so.kickingTeam === 'home'
                ? `${homeLabel} (P1) sút · ${awayLabel} (P2) cản`
                : `${awayLabel} (P2) sút · ${homeLabel} (P1) cản`
              : so.kickingTeam === 'home'
                ? 'Lượt bạn sút — Chỉnh mục tiêu & sút'
                : 'Lượt bạn cản — Di chuyển Trái/Phải'}
            <span className="text-amber-300 font-mono ml-1.5 tabular-nums">{Math.ceil(so.timer)}s</span>
          </div>
        )}

        {hud.phase === 'goal' && hud.lastGoal && (
          <div className="mb-16 sm:mt-auto sm:mb-8 flex items-stretch rounded-md border border-white/15 bg-[#0c141f]/94 shadow-2xl overflow-hidden max-w-[92vw]">
            <div
              className={`px-3 sm:px-4 py-2 sm:py-3 flex items-center justify-center font-display text-xl sm:text-3xl font-extrabold tracking-wider text-white ${
                hud.lastGoal.team === 'home' ? 'bg-red-600' : 'bg-blue-600'
              }`}
            >
              VÀO
            </div>
            <div className="px-3 sm:px-5 py-1.5 sm:py-2.5 flex flex-col justify-center min-w-0">
              <div className="font-display text-lg sm:text-2xl font-bold text-white leading-tight truncate">
                #{hud.lastGoal.scorerNumber} {hud.lastGoal.scorerName}
              </div>
              <div className="text-[11px] sm:text-xs text-amber-400 font-medium tabular-nums mt-0.5">
                {hud.lastGoal.speedKmh} km/h · xoáy {hud.lastGoal.curlDeg}°
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Desktop Keyboard Keycap Guide & Telemetry */}
      {!isTouch && (
        <div className="relative px-5 pb-3.5 flex items-end justify-between gap-4">
          {hud.phase === 'shootout' ? (
            <div className="mx-auto flex flex-wrap items-center justify-center gap-2 rounded-md border border-amber-400/35 bg-[#0c141f]/90 px-4 py-2 text-[11px] text-slate-200">
              <span className="inline-flex items-center gap-1"><Kbd>A</Kbd><Kbd>D</Kbd> / <Kbd>←</Kbd><Kbd>→</Kbd> Trái/Phải &amp; Đổ người</span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1"><Kbd>W</Kbd><Kbd>S</Kbd> / <Kbd>↑</Kbd><Kbd>↓</Kbd> Cao/Thấp</span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1">Chọn khung thành hoặc <Kbd>Space</Kbd>/<Kbd>Enter</Kbd> Sút</span>
            </div>
          ) : is2p ? (
            <>
              <div className="flex items-center gap-2 rounded-md border border-red-500/35 bg-[#0c141f]/88 px-3 py-2 text-[11px] text-slate-200">
                <span className="font-display text-sm font-bold text-red-400 mr-0.5">P1</span>
                <span className="inline-flex items-center gap-1"><Kbd>WASD</Kbd></span>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1"><Kbd>Space</Kbd> Sút</span>
                {isTeamMode && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1"><Kbd>E</Kbd> Chuyền AI</span>
                  </>
                )}
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1"><Kbd>C</Kbd> Xoạc</span>
              </div>

              <div className="text-xs text-slate-300/85 tabular-nums">
                {hud.ballSpeedKmh > 6 ? `${hud.ballSpeedKmh} km/h` : ''}
                {hud.ballSpinDeg > 8 ? ` · ${hud.ballSpinDeg}°` : ''}
              </div>

              <div className="flex items-center gap-2 rounded-md border border-blue-500/35 bg-[#0c141f]/88 px-3 py-2 text-[11px] text-slate-200">
                <span className="font-display text-sm font-bold text-blue-400 mr-0.5">P2</span>
                <span className="inline-flex items-center gap-1"><Kbd>↑←↓→</Kbd></span>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1"><Kbd>Enter</Kbd> Sút</span>
                {isTeamMode && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1"><Kbd>/</Kbd> Chuyền AI</span>
                  </>
                )}
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1"><Kbd>,</Kbd> Xoạc</span>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-md border border-white/12 bg-[#0c141f]/86 px-3.5 py-2 min-w-[158px]">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-white">
                    #{hud.activePlayerNumber} {hud.activePlayerName}
                  </span>
                  <span className="text-slate-400 tabular-nums">{hud.ballSpeedKmh} km/h</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full transition-[width] duration-75"
                    style={{
                      width: `${Math.round(hud.stamina * 100)}%`,
                      backgroundColor: hud.stamina > 0.35 ? '#f59e0b' : '#ef4444',
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-md border border-white/12 bg-[#0c141f]/86 px-3.5 py-2 text-[11px] text-slate-200">
                <span className="inline-flex items-center gap-1"><Kbd>WASD</Kbd> / <Kbd>↑←↓→</Kbd></span>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1"><Kbd>Space</Kbd> Sút</span>
                {isTeamMode && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1"><Kbd>E</Kbd> Chuyền</span>
                    <span className="text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1"><Kbd>Q</Kbd> Đổi người</span>
                  </>
                )}
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1"><Kbd>Shift</Kbd> Tăng tốc</span>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1"><Kbd>C</Kbd> Xoạc</span>
              </div>

              <div className="min-w-[90px] text-right text-xs text-slate-300/80 tabular-nums">
                {hud.ballSpinDeg > 8 ? `xoáy ${hud.ballSpinDeg}°` : ''}
              </div>
            </>
          )}
        </div>
      )}

      {/* Touch Devices: Streamlined 1-button Move + Shoot Control per Player */}
      {showTouchControls && (
        <MobileControls
          mode={hud.mode}
          format={hud.format}
          isShootout={hud.phase === 'shootout'}
          p1HasBall={hud.p1HasBall}
          p2HasBall={hud.p2HasBall}
          onMove={onPlayerMove}
          onSprintChange={onPlayerSprintChange}
          onShoot={onPlayerShoot}
          onTackle={onPlayerTackle}
          onPass={onPlayerPass}
          onSwitch={onPlayerSwitch}
        />
      )}
    </div>
  );
}
