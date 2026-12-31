/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Globe, Play, RotateCcw, Trophy, Users } from 'lucide-react';
import type {
  AiDifficulty,
  CameraPreset,
  LightingPreset,
  MatchFormat,
  RoomSummary,
  Team,
} from '../shared/protocol.ts';
import { PitchlineEngine, type HudSnapshot } from './game/engine.ts';
import { FootballNetClient } from './game/netClient.ts';
import {
  getMatchStageLabel,
  getShortTag,
  isHumanMatch,
  loadActiveTournamentId,
  loadSavedTournaments,
  matchAllowsDraw,
  recordMatchResult,
  removeSavedTournament,
  saveTournamentList,
  simulateAiMatch,
  simulateAiMatchesInCurrentRound,
  simulateAiMatchesInMatchRound,
  simulateAllRemainingAiMatches,
  upsertTournament,
  type TournamentMatch,
  type TournamentState,
} from './game/tournament.ts';
import { MatchHud } from './components/MatchHud.tsx';
import { MultiplayerModal } from './components/MultiplayerModal.tsx';
import { TeamBadge } from './components/TeamBadge.tsx';
import { TitleLockup } from './components/TitleLockup.tsx';
import { TournamentModal } from './components/TournamentModal.tsx';

type Screen = 'title' | 'playing';

const INITIAL_HUD: HudSnapshot = {
  phase: 'kickoff',
  mode: 'attract',
  format: '1v1',
  homeScore: 0,
  awayScore: 0,
  timeRemaining: 180,
  lastGoal: null,
  stats: {
    homeShots: 0,
    awayShots: 0,
    homeOnTarget: 0,
    awayOnTarget: 0,
    homeSaves: 0,
    awaySaves: 0,
    homePossessionTicks: 0,
    awayPossessionTicks: 0,
    topShotSpeedKmh: 0,
  },
  stamina: 1,
  activePlayerName: 'You',
  activePlayerNumber: 9,
  activeTeam: 'home',
  ballSpeedKmh: 0,
  ballSpinDeg: 0,
  muted: false,
  charge: 0,
  p1HasBall: false,
  p2HasBall: false,
  shootout: null,
};

function readPref<T extends string>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return (v as T) || fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PitchlineEngine | null>(null);
  const netRef = useRef<FootballNetClient | null>(null);

  const [screen, setScreen] = useState<Screen>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const [showMpModal, setShowMpModal] = useState(false);
  const [showCupModal, setShowCupModal] = useState(false);
  const [savedTournaments, setSavedTournaments] = useState<TournamentState[]>(() =>
    loadSavedTournaments(),
  );
  const [activeTournamentId, setActiveTournamentId] = useState<string | null>(() =>
    loadActiveTournamentId(),
  );
  const tournament =
    activeTournamentId ? savedTournaments.find((t) => t.id === activeTournamentId) ?? null : null;
  const [activeCupMatchId, setActiveCupMatchId] = useState<string | null>(null);
  const recordedMatchRef = useRef<string | null>(null);
  const [dockOpen, setDockOpen] = useState(false);
  const [matchFormat, setMatchFormat] = useState<MatchFormat>('1v1');
  const [mpDefaultFormat, setMpDefaultFormat] = useState<MatchFormat>('1v1');
  const [difficulty, setDifficulty] = useState<AiDifficulty>('pro');
  const [lighting, setLighting] = useState<LightingPreset>(() => readPref('pl_lighting', 'dusk'));
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(() => readPref('pl_camera', 'broadcast'));
  const [playerName, setPlayerName] = useState<string>(() => readPref('pl_name', 'Striker'));
  const [isTouch, setIsTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      window.innerWidth < 768 ||
      window.innerHeight < 520
    );
  });

  // Multiplayer state
  const [netConnected, setNetConnected] = useState(false);
  const [pingMs, setPingMs] = useState(0);
  const [clientId, setClientId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);

  // Mount isolated 3D Three.js engine once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const net = new FootballNetClient({
      onStatus: (connected, ping) => {
        setNetConnected(connected);
        setPingMs(ping);
      },
      onRoomJoined: (joinedRoom, id, state) => {
        setRoom(joinedRoom);
        setClientId(id);
        setMpError(null);
        if (joinedRoom.phase !== 'lobby' && state) {
          setShowMpModal(false);
          setScreen('playing');
          engineRef.current?.enterOnlineMatch(id, state);
        }
      },
      onRoomUpdated: (updated) => {
        setRoom(updated);
        if (updated.phase === 'kickoff' || updated.phase === 'playing') {
          setShowMpModal(false);
          setScreen('playing');
          setPaused(false);
          const cid = netRef.current?.getClientId() ?? '';
          setClientId(cid);
          engineRef.current?.enterOnlineMatch(cid);
        }
      },
      onRoomLeft: () => {
        setRoom(null);
        setMpError(null);
      },
      onError: (msg) => setMpError(msg),
      onState: (state) => {
        engineRef.current?.receiveOnlineState(state);
      },
      onEvents: (events) => {
        engineRef.current?.receiveEvents(events);
      },
    });
    netRef.current = net;

    const engine = new PitchlineEngine(
      el,
      (snap) => setHud(snap),
      (inp) => net.sendInput(inp),
      () => net.switchSlot(),
    );
    engineRef.current = engine;
    engine.setLighting(readPref('pl_lighting', 'dusk'));
    engine.setCameraPreset(readPref('pl_camera', 'broadcast'));

    return () => {
      engine.dispose();
      engineRef.current = null;
      net.disconnect();
      netRef.current = null;
    };
  }, []);

  // Re-evaluate touch/narrow-screen mode on resize or rotation
  useEffect(() => {
    const checkTouch = () => {
      setIsTouch(
        window.matchMedia?.('(pointer: coarse)').matches ||
          window.innerWidth < 768 ||
          window.innerHeight < 520,
      );
    };
    window.addEventListener('resize', checkTouch);
    window.addEventListener('orientationchange', checkTouch);
    return () => {
      window.removeEventListener('resize', checkTouch);
      window.removeEventListener('orientationchange', checkTouch);
    };
  }, []);

  const updateTournament = (next: TournamentState | null) => {
    if (!next) {
      setActiveTournamentId(null);
      saveTournamentList(savedTournaments, null);
      return;
    }
    const nextList = upsertTournament(savedTournaments, next);
    setSavedTournaments(nextList);
    setActiveTournamentId(next.id);
    saveTournamentList(nextList, next.id);
  };

  const selectSavedTournament = (id: string) => {
    setActiveTournamentId(id);
    saveTournamentList(savedTournaments, id);
  };

  const deleteSavedTournament = (id: string) => {
    const nextList = removeSavedTournament(savedTournaments, id);
    const nextActive = activeTournamentId === id ? null : activeTournamentId;
    setSavedTournaments(nextList);
    setActiveTournamentId(nextActive);
    saveTournamentList(nextList, nextActive);
  };

  // Compute active tournament match & ensure human club is always Home (Red) in solo mode
  const activeCupMatch =
    activeCupMatchId && tournament
      ? tournament.matches.find((m) => m.id === activeCupMatchId) ?? null
      : null;
  const rawHomeTeam = activeCupMatch && tournament
    ? tournament.teams.find((t) => t.id === activeCupMatch.homeTeamId) ?? null
    : null;
  const rawAwayTeam = activeCupMatch && tournament
    ? tournament.teams.find((t) => t.id === activeCupMatch.awayTeamId) ?? null
    : null;
  const cupSidesSwapped = Boolean(
    tournament?.mode === 'ai' && rawAwayTeam?.isHuman && !rawHomeTeam?.isHuman,
  );
  const activeHomeTeam = cupSidesSwapped ? rawAwayTeam : rawHomeTeam;
  const activeAwayTeam = cupSidesSwapped ? rawHomeTeam : rawAwayTeam;
  const activeRoundLabel =
    activeCupMatch && tournament
      ? `${tournament.name} · ${getMatchStageLabel(tournament, activeCupMatch)}`
      : null;

  // Automatically record tournament match results when Full Time arrives
  useEffect(() => {
    if (
      hud.phase !== 'fulltime' ||
      !activeCupMatchId ||
      !tournament ||
      recordedMatchRef.current === activeCupMatchId
    ) {
      return;
    }
    recordedMatchRef.current = activeCupMatchId;
    const hScore = cupSidesSwapped ? hud.awayScore : hud.homeScore;
    const aScore = cupSidesSwapped ? hud.homeScore : hud.awayScore;
    const hPen = hud.shootout
      ? cupSidesSwapped
        ? hud.shootout.awayScore
        : hud.shootout.homeScore
      : null;
    const aPen = hud.shootout
      ? cupSidesSwapped
        ? hud.shootout.homeScore
        : hud.shootout.awayScore
      : null;
    let updated = recordMatchResult(tournament, activeCupMatchId, hScore, aScore, hPen, aPen);
    // In AI tournaments, once the player finishes a match in a round, auto-simulate all remaining matches of that round
    if (tournament.mode === 'ai') {
      updated = simulateAiMatchesInMatchRound(updated, activeCupMatchId);
    }
    updateTournament(updated);
  }, [hud.phase, hud.homeScore, hud.awayScore, hud.shootout, activeCupMatchId, tournament, cupSidesSwapped]);

  // Global keyboard shortcuts (Esc Pause, H Toggle Dock, Enter Start from Title)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Escape') {
        if (showCupModal) {
          setShowCupModal(false);
        } else if (showMpModal) {
          setShowMpModal(false);
        } else if (screen === 'playing' && hud.phase !== 'fulltime') {
          setPaused((prev) => {
            const next = !prev;
            engineRef.current?.setPaused(next);
            return next;
          });
        }
      } else if (e.code === 'KeyH' && screen === 'playing') {
        setDockOpen((prev) => !prev);
      } else if (e.code === 'Enter' && screen === 'title' && !showMpModal && !showCupModal) {
        startLocal('ai');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleLightingChange = (preset: LightingPreset) => {
    setLighting(preset);
    engineRef.current?.setLighting(preset);
    try {
      localStorage.setItem('pl_lighting', preset);
    } catch {}
  };

  const handleCameraChange = (preset: CameraPreset) => {
    setCameraPreset(preset);
    engineRef.current?.setCameraPreset(preset);
    try {
      localStorage.setItem('pl_camera', preset);
    } catch {}
  };

  const handleNameChange = (name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem('pl_name', name);
    } catch {}
  };

  const openMultiplayer = (preferredFormat: MatchFormat) => {
    setMpDefaultFormat(preferredFormat);
    setMpError(null);
    setShowMpModal(true);
    netRef.current?.connect();
  };

  const startLocal = (mode: 'ai' | 'local2p' | 'practice', fmtOverride?: MatchFormat) => {
    if (room) {
      netRef.current?.leaveRoom();
      setRoom(null);
    }
    const chosenFormat = fmtOverride ?? matchFormat;
    setActiveCupMatchId(null);
    recordedMatchRef.current = null;
    setShowMpModal(false);
    setShowCupModal(false);
    setPaused(false);
    setScreen('playing');
    engineRef.current?.startLocalMode(mode, difficulty, 180, chosenFormat);
  };

  const playCupMatch = (match: TournamentMatch) => {
    if (!tournament) return;
    if (tournament.mode === 'ai' && !isHumanMatch(tournament, match)) return;
    if (room) {
      netRef.current?.leaveRoom();
      setRoom(null);
    }
    const fmt: MatchFormat = tournament.teamSize === 2 ? '2v2' : '1v1';
    setActiveCupMatchId(match.id);
    recordedMatchRef.current = null;
    setShowCupModal(false);
    setShowMpModal(false);
    setPaused(false);
    setScreen('playing');
    engineRef.current?.startLocalMode(
      tournament.mode,
      difficulty,
      tournament.matchDuration,
      fmt,
      matchAllowsDraw(match),
    );
  };

  const returnToTitle = () => {
    if (room) {
      netRef.current?.leaveRoom();
      setRoom(null);
    }
    setActiveCupMatchId(null);
    recordedMatchRef.current = null;
    setPaused(false);
    setShowMpModal(false);
    setScreen('title');
    engineRef.current?.startLocalMode('attract', 'pro', 180, '3v3');
  };

  const backToBracket = () => {
    setActiveCupMatchId(null);
    recordedMatchRef.current = null;
    setPaused(false);
    setScreen('title');
    setShowCupModal(true);
    engineRef.current?.startLocalMode('attract', 'pro', 180, '3v3');
  };

  const rematch = () => {
    if (hud.mode === 'online') {
      netRef.current?.rematch();
    } else {
      recordedMatchRef.current = null;
      engineRef.current?.restartLocalMatch();
    }
    setPaused(false);
  };

  const totalPoss = hud.stats.homePossessionTicks + hud.stats.awayPossessionTicks;
  const homePossPct = totalPoss > 0 ? Math.round((hud.stats.homePossessionTicks / totalPoss) * 100) : 50;
  const awayPossPct = 100 - homePossPct;

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#0b1118] touch-none">
      {/* Isolated full-bleed WebGL 3D canvas container */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Title Screen over live attract-mode stadium */}
      {screen === 'title' && (
        <div
          className="title-shell fixed inset-0 z-20 bg-gradient-to-b sm:bg-gradient-to-r from-[#070d15]/84 via-[#070d15]/48 to-[#070d15]/78 sm:to-transparent overflow-y-auto allow-touch-scroll pointer-events-none"
          style={{
            paddingTop: 'max(1rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(1.1rem, env(safe-area-inset-left))',
            paddingRight: 'max(1.1rem, env(safe-area-inset-right))',
          }}
        >
          <div className="title-main sm:pt-6 lg:pt-10 max-w-md lg:max-w-lg pointer-events-auto">
            <div>
              <div className="max-w-[210px] sm:max-w-[320px] mx-auto sm:mx-0">
                <TitleLockup />
              </div>
              <p className="title-hero-copy mt-2 sm:mt-3.5 text-xs sm:text-base text-slate-200/90 max-w-xs leading-relaxed mx-auto sm:mx-0">
                Vật lý xoáy Magnus chân thực, đá luân lưu, giải đấu và phòng chơi trực tuyến.
              </p>

              {/* Quiet format & AI difficulty selectors */}
              <div className="title-selectors mt-3.5 sm:mt-5 space-y-1.5 text-xs text-slate-300">
                <div className="flex items-center gap-2.5">
                  <span className="text-slate-400 w-16 text-left">Thể thức</span>
                  <div className="flex items-center gap-1">
                    {([
                      { id: '1v1', label: '1v1 + TM' },
                      { id: '2v2', label: '2v2 + TM' },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setMatchFormat(f.id)}
                        className={`px-2 py-1 rounded transition-colors ${
                          matchFormat === f.id ? 'bg-amber-500/25 text-amber-300 font-semibold border border-amber-400/40' : 'text-slate-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-slate-400 w-16 text-left">Độ khó</span>
                  <div className="flex items-center gap-1">
                    {([
                      { id: 'casual', label: 'Dễ' },
                      { id: 'pro', label: 'Vừa' },
                      { id: 'elite', label: 'Khó' },
                    ] as const).map((d) => (
                      <button
                        key={d.id}
                        onClick={() => setDifficulty(d.id)}
                        className={`px-2 py-1 rounded transition-colors ${
                          difficulty === d.id ? 'bg-white/20 text-white font-semibold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Primary & Mode CTAs */}
            <div className="title-cta-stack mt-5 sm:mt-6 flex flex-col gap-2.5 max-w-[300px]">
              <button
                onClick={() => startLocal('ai', matchFormat)}
                className="flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                Chơi với máy ({matchFormat === '2v2' ? '2v2' : '1v1'} + TM)
              </button>

              <button
                onClick={() => startLocal('local2p', matchFormat)}
                className="flex items-center justify-center gap-2 rounded-lg border border-white/20 bg-[#0d1623]/90 px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#162438] transition-colors whitespace-nowrap"
              >
                <Users className="w-4 h-4 text-amber-400" />
                2 người chơi ({matchFormat === '2v2' ? '2v2' : '1v1'} + TM AI)
              </button>

              <button
                onClick={() => setShowCupModal(true)}
                className="flex items-center justify-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/12 px-5 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/20 hover:text-white transition-colors whitespace-nowrap"
              >
                <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">
                  {tournament
                    ? `Giải đấu · ${tournament.name}`
                    : savedTournaments.length > 0
                      ? `Giải đấu (${savedTournaments.length} đã lưu)`
                      : 'Tạo giải đấu'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => openMultiplayer(matchFormat)}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#0d1623]/82 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#162438] hover:text-white transition-colors whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Chơi Online
                </button>
                <button
                  onClick={() => startLocal('practice', matchFormat)}
                  className="rounded-lg border border-white/15 bg-[#0d1623]/82 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#162438] hover:text-white transition-colors whitespace-nowrap"
                >
                  Tập luyện
                </button>
              </div>
            </div>
          </div>

          {/* Flat bottom control hint line */}
          <div className="title-bottom-bar flex flex-wrap items-center justify-center sm:justify-between gap-2 sm:gap-3 pt-3 text-[11px] sm:text-xs text-slate-300/85">
            {isTouch ? (
              <span className="text-center">Kéo nút tròn để di chuyển · Chạm hoặc thả khi có bóng để sút</span>
            ) : (
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  <strong className="text-red-400">P1:</strong> WASD · Space Sút · E Chuyền AI
                </span>
                <span className="text-slate-600">|</span>
                <span>
                  <strong className="text-blue-400">P2:</strong> ↑←↓→ · Enter Sút · / Chuyền AI
                </span>
              </span>
            )}
            <div className="flex items-center gap-2 pointer-events-auto">
              {([
                { id: 'dusk', label: 'Hoàng hôn' },
                { id: 'day', label: 'Ngày' },
                { id: 'night', label: 'Đêm' },
              ] as const).map((l) => (
                <button
                  key={l.id}
                  onClick={() => handleLightingChange(l.id)}
                  className={`px-2 py-0.5 rounded transition-colors ${
                    lighting === l.id ? 'text-amber-400 font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Active Match HUD */}
      {screen === 'playing' && (
        <MatchHud
          hud={hud}
          lighting={lighting}
          cameraPreset={cameraPreset}
          dockOpen={dockOpen}
          isTouch={isTouch}
          paused={paused}
          roomCode={room?.code ?? null}
          pingMs={pingMs}
          homeLabel={activeHomeTeam ? getShortTag(activeHomeTeam.name, activeHomeTeam.tag) : undefined}
          awayLabel={activeAwayTeam ? getShortTag(activeAwayTeam.name, activeAwayTeam.tag) : undefined}
          homeBadge={
            activeHomeTeam
              ? {
                  name: activeHomeTeam.name,
                  tag: activeHomeTeam.tag,
                  colorHex: activeHomeTeam.colorHex,
                  secondaryHex: activeHomeTeam.secondaryHex,
                  logoUrl: activeHomeTeam.logoUrl,
                  kind: tournament?.teamKind,
                }
              : null
          }
          awayBadge={
            activeAwayTeam
              ? {
                  name: activeAwayTeam.name,
                  tag: activeAwayTeam.tag,
                  colorHex: activeAwayTeam.colorHex,
                  secondaryHex: activeAwayTeam.secondaryHex,
                  logoUrl: activeAwayTeam.logoUrl,
                  kind: tournament?.teamKind,
                }
              : null
          }
          roundLabel={activeRoundLabel}
          onToggleDock={() => setDockOpen((v) => !v)}
          onLightingChange={handleLightingChange}
          onCameraChange={handleCameraChange}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => {
            setPaused(true);
            engineRef.current?.setPaused(true);
          }}
          onPlayerMove={(player, x, z) => engineRef.current?.setPlayerTouchMove(player, x, z)}
          onPlayerSprintChange={(player, s) => engineRef.current?.setPlayerTouchSprint(player, s)}
          onPlayerShoot={(player, power) => engineRef.current?.triggerPlayerShoot(player, power)}
          onPlayerTackle={(player) => engineRef.current?.triggerPlayerTackle(player)}
          onPlayerPass={(player) => engineRef.current?.triggerPlayerPass(player)}
          onPlayerSwitch={(player) => engineRef.current?.switchTeamPlayer(player)}
        />
      )}

      {/* Pause Modal */}
      {screen === 'playing' && paused && hud.phase !== 'fulltime' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3">
          <div className="modal-short-scroll modal-short-pad w-full max-w-sm max-h-[92dvh] overflow-y-auto allow-touch-scroll rounded-xl border border-white/15 bg-[#0e1622] p-4 sm:p-6 text-center shadow-2xl space-y-3 sm:space-y-4">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white">Tạm dừng</h2>
            <p className="text-xs text-slate-400">
              {hud.mode === 'online'
                ? 'Trận đấu trực tuyến vẫn tiếp tục khi tạm dừng.'
                : 'Đã tạm dừng trận đấu.'}
            </p>

            {/* Camera & Stadium presets accessible on mobile too */}
            <div className="grid grid-cols-2 gap-3 text-left pt-1">
              <div>
                <div className="text-[11px] text-slate-400 mb-1">Góc quay</div>
                <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-[#080d14] border border-white/10">
                  {([
                    { id: 'broadcast', label: 'TV' },
                    { id: 'pro', label: 'Cận' },
                    { id: 'tactical', label: 'Cao' },
                  ] as const).map((c) => (
                    <button
                      key={c.id}
                      onClick={() => handleCameraChange(c.id)}
                      className={`py-1.5 rounded text-[10px] font-medium ${
                        cameraPreset === c.id ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 mb-1">Sân vận động</div>
                <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-[#080d14] border border-white/10">
                  {([
                    { id: 'dusk', label: 'Chiều' },
                    { id: 'day', label: 'Ngày' },
                    { id: 'night', label: 'Đêm' },
                  ] as const).map((l) => (
                    <button
                      key={l.id}
                      onClick={() => handleLightingChange(l.id)}
                      className={`py-1.5 rounded text-[10px] font-medium ${
                        lighting === l.id ? 'bg-slate-200 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                onClick={() => {
                  setPaused(false);
                  engineRef.current?.setPaused(false);
                }}
                className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                Tiếp tục
              </button>
              {hud.mode !== 'online' && (
                <button
                  onClick={rematch}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Chơi lại từ đầu
                </button>
              )}
              <button
                onClick={returnToTitle}
                className="rounded-lg border border-white/10 px-5 py-2.5 text-sm font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                Về màn hình chính
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Time Results Modal */}
      {screen === 'playing' && hud.phase === 'fulltime' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-3">
          <div className="modal-short-scroll w-full max-w-md max-h-[94dvh] flex flex-col rounded-xl border border-white/15 bg-[#0e1622] overflow-hidden shadow-2xl">
            <div className="overflow-y-auto allow-touch-scroll flex-1">
            <div className="modal-short-pad px-4 sm:px-6 py-4 sm:py-5 text-center border-b border-white/10 bg-[#080d14]">
              <div className="text-xs font-medium text-amber-400 tracking-wide">
                {activeRoundLabel ? `${activeRoundLabel} · Hết giờ` : 'Hết giờ'}
              </div>
              <div className="mt-2 flex items-center justify-center gap-6 font-display">
                <div className="min-w-[92px] flex flex-col items-center gap-1">
                  {activeHomeTeam && (
                    <TeamBadge
                      name={activeHomeTeam.name}
                      tag={activeHomeTeam.tag}
                      colorHex={activeHomeTeam.colorHex}
                      secondaryHex={activeHomeTeam.secondaryHex}
                      logoUrl={activeHomeTeam.logoUrl}
                      kind={tournament?.teamKind}
                      size={32}
                    />
                  )}
                  <div className="text-sm font-bold text-red-400 truncate max-w-[120px]">
                    {activeHomeTeam?.name ?? 'ĐỎ'}
                  </div>
                  <div className="text-5xl font-extrabold text-white tabular-nums">{hud.homeScore}</div>
                </div>
                <div className="text-2xl text-slate-600">:</div>
                <div className="min-w-[92px] flex flex-col items-center gap-1">
                  {activeAwayTeam && (
                    <TeamBadge
                      name={activeAwayTeam.name}
                      tag={activeAwayTeam.tag}
                      colorHex={activeAwayTeam.colorHex}
                      secondaryHex={activeAwayTeam.secondaryHex}
                      logoUrl={activeAwayTeam.logoUrl}
                      kind={tournament?.teamKind}
                      size={32}
                    />
                  )}
                  <div className="text-sm font-bold text-blue-400 truncate max-w-[120px]">
                    {activeAwayTeam?.name ?? 'XANH'}
                  </div>
                  <div className="text-5xl font-extrabold text-white tabular-nums">{hud.awayScore}</div>
                </div>
              </div>
              {hud.shootout && (
                <div className="mt-1.5 text-xs font-semibold text-amber-300 tabular-nums">
                  Luân lưu: {hud.shootout.homeScore} – {hud.shootout.awayScore}
                </div>
              )}
              <div className="mt-2 text-sm text-slate-300">
                {(() => {
                  const hTotal = hud.homeScore;
                  const aTotal = hud.awayScore;
                  const homeName = activeHomeTeam?.name ?? 'Đội Đỏ';
                  const awayName = activeAwayTeam?.name ?? 'Đội Xanh';
                  if (hTotal > aTotal) return `${homeName} giành chiến thắng`;
                  if (aTotal > hTotal) return `${awayName} giành chiến thắng`;
                  if (hud.shootout) {
                    if (hud.shootout.homeScore > hud.shootout.awayScore) {
                      return `${homeName} thắng trên chấm luân lưu`;
                    }
                    if (hud.shootout.awayScore > hud.shootout.homeScore) {
                      return `${awayName} thắng trên chấm luân lưu`;
                    }
                  }
                  return 'Trận đấu kết thúc với tỉ số hoà';
                })()}
              </div>
            </div>

            <div className="modal-short-pad p-4 sm:p-6 space-y-2 sm:space-y-2.5 text-sm tabular-nums">
              {[
                { label: 'Cú sút', h: hud.stats.homeShots, a: hud.stats.awayShots },
                { label: 'Trúng đích', h: hud.stats.homeOnTarget, a: hud.stats.awayOnTarget },
                { label: 'Cản phá', h: hud.stats.homeSaves, a: hud.stats.awaySaves },
                { label: 'Kiểm soát', h: `${homePossPct}%`, a: `${awayPossPct}%` },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between border-b border-white/5 pb-2">
                  <span className="font-semibold text-white w-14">{row.h}</span>
                  <span className="text-xs text-slate-400">{row.label}</span>
                  <span className="font-semibold text-white w-14 text-right">{row.a}</span>
                </div>
              ))}
              {hud.stats.topShotSpeedKmh > 0 && (
                <div className="text-center text-xs text-amber-400 pt-1">
                  Cú sút nhanh nhất · {hud.stats.topShotSpeedKmh} km/h
                </div>
              )}

              <div className="flex gap-3 pt-4">
                {activeCupMatchId ? (
                  <button
                    onClick={backToBracket}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
                  >
                    <Trophy className="w-4 h-4" />
                    Về bảng đấu
                  </button>
                ) : (
                  (hud.mode !== 'online' || room?.hostId === clientId) && (
                    <button
                      onClick={rematch}
                      className="flex-1 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
                    >
                      Đá lại
                    </button>
                  )
                )}
                <button
                  onClick={returnToTitle}
                  className="flex-1 rounded-lg border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/15 transition-colors"
                >
                  Trang chủ
                </button>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Online Multiplayer Modal */}
      {showMpModal && (
        <MultiplayerModal
          connected={netConnected}
          pingMs={pingMs}
          clientId={clientId}
          room={room}
          error={mpError}
          playerName={playerName}
          defaultFormat={mpDefaultFormat}
          onNameChange={handleNameChange}
          onCreateRoom={(diff, dur, fmt) => netRef.current?.createRoom(playerName, diff, dur, fmt)}
          onJoinRoom={(code) => netRef.current?.joinRoom(code, playerName)}
          onQuickMatch={(fmt) => netRef.current?.quickMatch(playerName, fmt)}
          onLeaveRoom={() => netRef.current?.leaveRoom()}
          onSwitchTeam={(team: Team) => netRef.current?.switchTeam(team)}
          onUpdateSettings={(diff, dur, fmt) => netRef.current?.updateSettings(diff, dur, fmt)}
          onStartMatch={() => netRef.current?.startMatch()}
          onClose={() => setShowMpModal(false)}
        />
      )}

      {/* Custom Knockout Tournament Modal */}
      {showCupModal && (
        <TournamentModal
          tournament={tournament}
          savedTournaments={savedTournaments}
          onCreateTournament={(cup) => updateTournament(cup)}
          onSelectTournament={selectSavedTournament}
          onDeleteTournament={deleteSavedTournament}
          onPlayMatch={playCupMatch}
          onSimMatch={(matchId) => {
            if (!tournament) return;
            updateTournament(simulateAiMatch(tournament, matchId));
          }}
          onSimAllAiInRound={() => {
            if (!tournament) return;
            updateTournament(simulateAiMatchesInCurrentRound(tournament));
          }}
          onSimAllRemaining={() => {
            if (!tournament) return;
            updateTournament(simulateAllRemainingAiMatches(tournament));
          }}
          onLeaveTournament={() => updateTournament(null)}
          onClose={() => setShowCupModal(false)}
        />
      )}
    </div>
  );
}
