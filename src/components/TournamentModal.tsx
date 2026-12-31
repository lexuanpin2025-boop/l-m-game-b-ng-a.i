import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FastForward,
  Play,
  RefreshCw,
  Shuffle,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  COMPETITION_PRESETS,
  getCompetitionSeason,
  type CompetitionId,
} from '../game/competitions.ts';
import {
  computeStandings,
  createDefaultTeams,
  createPresetTournament,
  createTournament,
  findNextPlayableMatch,
  getActiveGroupRound,
  getActiveLeagueRound,
  getBestThirdPlacedTeamIds,
  getKnockoutRoundLabel,
  getMatchStageLabel,
  getTournamentProgressLabel,
  isHumanMatch,
  isPlayerEliminated,
  type StandingRow,
  type TournamentMatch,
  type TournamentMode,
  type TournamentSize,
  type TournamentState,
  type TournamentTeam,
  type TournamentTeamSize,
} from '../game/tournament.ts';
import { TeamBadge } from './TeamBadge.tsx';

interface TournamentModalProps {
  tournament: TournamentState | null;
  savedTournaments: TournamentState[];
  onCreateTournament: (cup: TournamentState) => void;
  onSelectTournament: (id: string) => void;
  onDeleteTournament: (id: string) => void;
  onPlayMatch: (match: TournamentMatch) => void;
  onSimMatch: (matchId: string) => void;
  onSimAllAiInRound: () => void;
  onSimAllRemaining: () => void;
  onLeaveTournament: () => void;
  onClose: () => void;
}

const SIZES: TournamentSize[] = [4, 8, 16, 32];

type ActiveTab = 'standings' | 'fixtures' | 'bracket' | 'teams';

function FormBadges({ form }: { form: ('W' | 'D' | 'L')[] }) {
  if (form.length === 0) return <span className="text-slate-600">–</span>;
  return (
    <div className="flex items-center justify-end gap-0.5">
      {form.map((res, idx) => (
        <span
          key={idx}
          className={`w-4 h-4 inline-flex items-center justify-center rounded text-[9px] font-bold ${
            res === 'W'
              ? 'bg-emerald-500/25 text-emerald-300'
              : res === 'D'
                ? 'bg-slate-500/25 text-slate-300'
                : 'bg-red-500/25 text-red-300'
          }`}
        >
          {res === 'W' ? 'T' : res === 'D' ? 'H' : 'B'}
        </span>
      ))}
    </div>
  );
}

export function TournamentModal({
  tournament,
  savedTournaments,
  onCreateTournament,
  onSelectTournament,
  onDeleteTournament,
  onPlayMatch,
  onSimMatch,
  onSimAllAiInRound,
  onSimAllRemaining,
  onLeaveTournament,
  onClose,
}: TournamentModalProps) {
  // Setup state
  const [selectedComp, setSelectedComp] = useState<CompetitionId>('world_cup');
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('2026');
  const [selectedTeamIdx, setSelectedTeamIdx] = useState(0);
  const [cupName, setCupName] = useState('Cúp Pitchline');
  const [mode, setMode] = useState<TournamentMode>('ai');
  const [size, setSize] = useState<TournamentSize>(8);
  const [teamSize, setTeamSize] = useState<TournamentTeamSize>(1);
  const [matchDuration, setMatchDuration] = useState(90);
  const [teamNames, setTeamNames] = useState<string[]>(() =>
    createDefaultTeams(8, 'ai').map((t) => t.name),
  );

  // Active tournament navigation state
  const [tab, setTab] = useState<ActiveTab>('standings');
  const [viewRound, setViewRound] = useState(0);
  const [onlyMyGroup, setOnlyMyGroup] = useState(false);

  // Sync default tab & round whenever tournament changes or knockout begins
  useEffect(() => {
    if (!tournament) return;
    if (tournament.formatType === 'knockout') {
      setTab('bracket');
    } else if (tournament.formatType === 'group_knockout') {
      if (tournament.knockoutSeeded) {
        setTab('bracket');
      } else {
        setTab('standings');
        setViewRound(getActiveGroupRound(tournament));
      }
    } else {
      setTab('standings');
      setViewRound(getActiveLeagueRound(tournament));
    }
  }, [tournament?.id, tournament?.knockoutSeeded]);

  const activePreset =
    selectedComp !== 'custom'
      ? COMPETITION_PRESETS.find((c) => c.id === selectedComp) ?? null
      : null;

  const activeSeason = activePreset ? getCompetitionSeason(activePreset, selectedSeasonId) : null;

  const handleSelectComp = (compId: CompetitionId) => {
    setSelectedComp(compId);
    setSelectedTeamIdx(0);
    const preset = COMPETITION_PRESETS.find((c) => c.id === compId);
    if (preset && preset.seasons.length > 0) {
      setSelectedSeasonId(preset.seasons[0].id);
    }
  };

  const handleSelectSeason = (seasonId: string) => {
    setSelectedSeasonId(seasonId);
    setSelectedTeamIdx(0);
  };

  const handleSizeChange = (nextSize: TournamentSize) => {
    setSize(nextSize);
    const defaults = createDefaultTeams(nextSize, mode);
    setTeamNames((prev) =>
      defaults.map((d, i) => (prev[i] && prev[i].trim() ? prev[i] : d.name)),
    );
  };

  const handleModeChange = (nextMode: TournamentMode) => {
    setMode(nextMode);
    if (nextMode === 'ai' && teamNames[0] === 'Sói Đỏ') {
      setTeamNames((prev) => ['Đội của bạn', ...prev.slice(1)]);
    } else if (nextMode === 'local2p' && teamNames[0] === 'Đội của bạn') {
      setTeamNames((prev) => ['Sói Đỏ', ...prev.slice(1)]);
    }
  };

  const handleShuffleNames = () => {
    setTeamNames((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
  };

  const handleCreate = () => {
    if (selectedComp !== 'custom' && activeSeason) {
      const cup = createPresetTournament({
        competitionId: selectedComp,
        seasonId: activeSeason.id,
        selectedTeamIndex: selectedTeamIdx,
        mode,
        teamSize,
        matchDuration,
      });
      onCreateTournament(cup);
      return;
    }
    const cup = createTournament({
      name: cupName,
      mode,
      size,
      teamSize,
      matchDuration,
      teamNames,
      randomizeDraw: true,
    });
    onCreateTournament(cup);
  };

  const getTeam = (id: string | null): TournamentTeam | null =>
    tournament && id ? tournament.teams.find((t) => t.id === id) ?? null : null;

  const champion = tournament?.championId ? getTeam(tournament.championId) : null;
  const nextPlayable = tournament ? findNextPlayableMatch(tournament) : null;
  const eliminated = tournament ? isPlayerEliminated(tournament) : false;
  const humanTeam =
    tournament && tournament.mode === 'ai'
      ? tournament.teams.find((t) => t.isHuman) ?? null
      : null;

  const hasPendingAiMatch = tournament
    ? tournament.matches.some(
        (m) => !m.played && m.homeTeamId && m.awayTeamId && !isHumanMatch(tournament, m),
      )
    : false;

  const bestThirdIds =
    tournament && tournament.formatType === 'group_knockout' && (tournament.bestThirdCount ?? 0) > 0
      ? getBestThirdPlacedTeamIds(tournament)
      : new Set<string>();

  const formatSubtitle = (cup: TournamentState) => {
    const modeStr = cup.mode === 'ai' ? 'Chơi với máy' : '2 người chơi';
    const teamStr = cup.teamSize === 1 ? '1v1 + TM' : '2v2 + TM';
    const koLabel = (cup.groupIds?.length ?? 0) === 12 ? 'Vòng 1/16' : 'Vòng 1/8';
    const typeStr =
      cup.formatType === 'league'
        ? `${cup.size} đội · ${cup.totalRounds} vòng tính điểm`
        : cup.formatType === 'group_knockout'
          ? `${cup.size} đội · ${cup.groupIds?.length ?? 0} bảng + ${koLabel}`
          : `${cup.size} đội · Loại trực tiếp`;
    return `${typeStr} · ${teamStr} · ${modeStr} · ${cup.matchDuration}s`;
  };

  const renderBadge = (team: TournamentTeam | null, badgeSize = 18) => {
    if (!team) {
      return (
        <span
          className="inline-block rounded-full bg-white/10 shrink-0"
          style={{ width: badgeSize, height: badgeSize }}
        />
      );
    }
    return (
      <TeamBadge
        name={team.name}
        tag={team.tag}
        colorHex={team.colorHex}
        secondaryHex={team.secondaryHex}
        logoUrl={team.logoUrl}
        kind={tournament?.teamKind}
        size={badgeSize}
      />
    );
  };

  const renderMatchCard = (m: TournamentMatch, compact?: boolean) => {
    if (!tournament) return null;
    const h = getTeam(m.homeTeamId);
    const a = getTeam(m.awayTeamId);
    const ready = Boolean(h && a && !m.played);
    const human = isHumanMatch(tournament, m);
    const involvesMyTeam =
      tournament.mode === 'ai' &&
      humanTeam &&
      (m.homeTeamId === humanTeam.id || m.awayTeamId === humanTeam.id);

    return (
      <div
        key={m.id}
        className={`rounded-lg border bg-[#080d14] ${compact ? 'p-2.5 space-y-1.5' : 'p-3 space-y-2'} ${
          ready && human
            ? 'border-amber-400/65'
            : involvesMyTeam
              ? 'border-amber-400/30'
              : 'border-white/10'
        }`}
      >
        {m.stage === 'group' && m.groupId && (
          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500">
            <span>Bảng {m.groupId}</span>
            <span>Lượt {m.roundIndex + 1}</span>
          </div>
        )}
        {[
          {
            team: h,
            score: m.homeScore,
            pen: m.homePen,
            isWin: Boolean(m.winnerId && m.winnerId === m.homeTeamId),
          },
          {
            team: a,
            score: m.awayScore,
            pen: m.awayPen,
            isWin: Boolean(m.winnerId && m.winnerId === m.awayTeamId),
          },
        ].map((row, idx) => (
          <div
            key={idx}
            className={`flex items-center justify-between gap-2 text-xs ${
              row.isWin
                ? 'text-amber-300 font-bold'
                : row.team?.isHuman && tournament.mode === 'ai'
                  ? 'text-white font-semibold'
                  : m.played
                    ? 'text-slate-400'
                    : 'text-slate-200'
            }`}
          >
            <span className="truncate flex items-center gap-1.5">
              {renderBadge(row.team, 18)}
              <span className="truncate">{row.team?.name ?? 'Chưa rõ'}</span>
            </span>
            <span className="tabular-nums font-mono shrink-0">
              {row.score !== null ? row.score : '–'}
              {row.pen !== null ? (
                <span className="text-[10px] text-slate-400 ml-0.5">({row.pen})</span>
              ) : null}
            </span>
          </div>
        ))}

        {ready && (
          <div className="flex items-center gap-1.5 pt-1 border-t border-white/5">
            {human ? (
              <button
                type="button"
                onClick={() => onPlayMatch(m)}
                className="flex-1 rounded bg-amber-500/95 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                Đá
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSimMatch(m.id)}
                className="flex-1 rounded border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                Mô phỏng
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderStandingsTable = (rows: StandingRow[], opts: { isGroup: boolean }) => {
    if (!tournament) return null;
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-xs tabular-nums">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-white/10">
              <th className="py-1.5 pl-1.5 text-left w-6">#</th>
              <th className="py-1.5 text-left">Đội</th>
              <th className="py-1.5 text-center w-7">Tr</th>
              <th className="py-1.5 text-center w-7">T</th>
              <th className="py-1.5 text-center w-7">H</th>
              <th className="py-1.5 text-center w-7">B</th>
              {!opts.isGroup && (
                <>
                  <th className="py-1.5 text-center w-8 hidden sm:table-cell">BT</th>
                  <th className="py-1.5 text-center w-8 hidden sm:table-cell">BB</th>
                </>
              )}
              <th className="py-1.5 text-center w-9">HS</th>
              <th className="py-1.5 text-center w-8 font-bold text-slate-300">Đ</th>
              {!opts.isGroup && <th className="py-1.5 pr-1.5 text-right w-24 hidden sm:table-cell">Phong độ</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              const isHuman = tournament.mode === 'ai' && r.team.isHuman;
              const isTopQual = opts.isGroup
                ? idx < (tournament.advancePerGroup ?? 2)
                : idx === 0;
              const isUclZone = !opts.isGroup && idx >= 1 && idx < 4;
              const isThirdQual = opts.isGroup && idx === 2 && bestThirdIds.has(r.team.id);
              const isRelegation = !opts.isGroup && idx >= rows.length - 3;

              return (
                <tr
                  key={r.team.id}
                  className={`border-b border-white/5 last:border-b-0 ${
                    isHuman ? 'bg-amber-500/15' : ''
                  }`}
                >
                  <td
                    className={`py-1.5 pl-1.5 font-mono text-[11px] border-l-2 ${
                      isTopQual
                        ? 'border-emerald-400 text-emerald-300 font-bold'
                        : isUclZone
                          ? 'border-sky-400 text-sky-300 font-semibold'
                          : isThirdQual
                            ? 'border-sky-400 text-sky-300 font-semibold'
                            : isRelegation
                              ? 'border-red-400/70 text-red-300'
                              : 'border-transparent text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </td>
                  <td className="py-1.5 pr-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {renderBadge(r.team, 18)}
                      <span
                        className={`truncate ${
                          isHuman ? 'text-amber-200 font-bold' : 'text-slate-100'
                        }`}
                      >
                        {r.team.name}
                      </span>
                    </div>
                  </td>
                  <td className="py-1.5 text-center text-slate-400">{r.played}</td>
                  <td className="py-1.5 text-center text-slate-300">{r.won}</td>
                  <td className="py-1.5 text-center text-slate-400">{r.drawn}</td>
                  <td className="py-1.5 text-center text-slate-400">{r.lost}</td>
                  {!opts.isGroup && (
                    <>
                      <td className="py-1.5 text-center text-slate-400 hidden sm:table-cell">{r.gf}</td>
                      <td className="py-1.5 text-center text-slate-400 hidden sm:table-cell">{r.ga}</td>
                    </>
                  )}
                  <td className="py-1.5 text-center text-slate-300">
                    {r.gd > 0 ? `+${r.gd}` : r.gd}
                  </td>
                  <td className="py-1.5 text-center font-bold text-white">{r.pts}</td>
                  {!opts.isGroup && (
                    <td className="py-1.5 pr-1.5 hidden sm:table-cell">
                      <FormBadges form={r.form} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const maxFixtureRound =
    tournament?.formatType === 'league'
      ? tournament.totalRounds - 1
      : 2;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 pointer-events-auto"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
      }}
    >
      <div className="modal-short-scroll w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-xl border border-white/15 bg-[#0e1622] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="modal-short-pad flex items-center justify-between px-3.5 sm:px-6 py-2.5 sm:py-3.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Trophy
              className="w-5 h-5 shrink-0"
              style={{ color: tournament?.accentHex ?? '#f59e0b' }}
            />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white leading-tight truncate">
                {tournament ? tournament.name : 'Giải đấu'}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 tabular-nums truncate">
                {tournament
                  ? formatSubtitle(tournament)
                  : 'Chọn giải đấu, mùa giải và đội bóng yêu thích với logo đầy đủ'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Đóng giải đấu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto allow-touch-scroll p-3 sm:p-6">
          {!tournament ? (
            /* Competition Selection & Saved Tournaments Hub */
            <div className="space-y-4">
              {/* Saved In-Progress & Completed Tournaments */}
              {savedTournaments.length > 0 && (
                <div className="rounded-lg border border-white/10 bg-[#080d14] p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-amber-300">
                      Giải đấu đã lưu ({savedTournaments.length})
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Chuyển sang giải mới sẽ không làm mất giải đang đấu
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto allow-touch-scroll pr-1">
                    {savedTournaments.map((saved) => {
                      const myTeam =
                        saved.mode === 'ai'
                          ? saved.teams.find((t) => t.isHuman) ?? null
                          : null;
                      return (
                        <div
                          key={saved.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0e1622] px-3 py-2"
                          style={{ borderLeftWidth: 3, borderLeftColor: saved.accentHex ?? '#f59e0b' }}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {myTeam ? (
                              <TeamBadge
                                name={myTeam.name}
                                tag={myTeam.tag}
                                colorHex={myTeam.colorHex}
                                secondaryHex={myTeam.secondaryHex}
                                logoUrl={myTeam.logoUrl}
                                kind={saved.teamKind}
                                size={24}
                              />
                            ) : (
                              <Trophy
                                className="w-5 h-5 shrink-0"
                                style={{ color: saved.accentHex ?? '#f59e0b' }}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {saved.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {myTeam ? `${myTeam.name} · ` : '2 người · '}
                                {getTournamentProgressLabel(saved)}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onSelectTournament(saved.id)}
                              className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 transition-colors"
                            >
                              {saved.championId ? 'Xem' : 'Tiếp tục'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTournament(saved.id)}
                              className="p-1 rounded-md text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                              aria-label={`Xoá ${saved.name}`}
                              title="Xoá giải đã lưu"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Competition Cards */}
              <div>
                <div className="text-xs font-medium text-slate-300 mb-2">Tạo giải đấu mới</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {COMPETITION_PRESETS.map((comp) => {
                    const active = selectedComp === comp.id;
                    return (
                      <button
                        key={comp.id}
                        type="button"
                        onClick={() => handleSelectComp(comp.id)}
                        className={`text-left rounded-lg border px-3 py-2.5 transition-colors ${
                          active
                            ? 'bg-white/10 text-white'
                            : 'border-white/10 bg-[#080d14] text-slate-300 hover:bg-white/5'
                        }`}
                        style={active ? { borderColor: comp.accentHex } : undefined}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: comp.accentHex }}
                          />
                          <span className="text-xs font-bold truncate">{comp.shortName}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1 truncate">
                          {comp.description}
                        </div>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => handleSelectComp('custom')}
                    className={`text-left rounded-lg border px-3 py-2.5 transition-colors ${
                      selectedComp === 'custom'
                        ? 'border-amber-400 bg-white/10 text-white'
                        : 'border-white/10 bg-[#080d14] text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Shuffle className="w-3 h-3 text-amber-400 shrink-0" />
                      <span className="text-xs font-bold truncate">Giải tự tạo</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 truncate">
                      4–32 đội · Loại trực tiếp
                    </div>
                  </button>
                </div>

                {/* Season Selector for Preset Competitions */}
                {activePreset && activeSeason && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-300">Mùa giải:</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activePreset.seasons.map((s) => {
                        const isCur = activeSeason.id === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handleSelectSeason(s.id)}
                            className={`rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                              isCur
                                ? 'text-slate-950 font-bold'
                                : 'border-white/15 bg-[#080d14] text-slate-300 hover:text-white hover:bg-white/10'
                            }`}
                            style={
                              isCur
                                ? {
                                    backgroundColor: activePreset.accentHex,
                                    borderColor: activePreset.accentHex,
                                  }
                                : undefined
                            }
                          >
                            {s.label}
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-[11px] text-slate-400 sm:ml-auto">
                      {activeSeason.formatSummary ?? activePreset.formatSummary}
                    </span>
                  </div>
                )}
              </div>

              {/* Common Options */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="text-xs font-medium text-slate-300 mb-1.5">Chế độ</div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#080d14] border border-white/10">
                    <button
                      type="button"
                      onClick={() => handleModeChange('ai')}
                      className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                        mode === 'ai' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Chơi với máy
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange('local2p')}
                      className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                        mode === 'local2p' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Users className="w-3 h-3 inline mr-1 -mt-0.5" />
                      2 người
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-300 mb-1.5">Số người mỗi đội</div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#080d14] border border-white/10">
                    <button
                      type="button"
                      onClick={() => setTeamSize(1)}
                      className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                        teamSize === 1 ? 'bg-slate-200 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      1v1 + TM
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeamSize(2)}
                      className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                        teamSize === 2 ? 'bg-slate-200 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      2v2 + TM
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-300 mb-1.5">Thời lượng trận</div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#080d14] border border-white/10">
                    {[60, 90, 120].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setMatchDuration(sec)}
                        className={`py-2 rounded-md text-xs font-semibold tabular-nums transition-colors ${
                          matchDuration === sec ? 'bg-slate-200 text-slate-950' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Preset Participating Teams Grid (with Logos!) OR Custom Cup Form */}
              {activePreset && activeSeason ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-medium text-slate-300">
                      {mode === 'ai'
                        ? `Các đội tham dự mùa ${activeSeason.id} (${activeSeason.teams.length} đội) · Đang chọn: `
                        : `Các đội tham dự mùa ${activeSeason.id} (${activeSeason.teams.length} đội)`}
                      {mode === 'ai' && (
                        <strong className="text-amber-300">
                          {activeSeason.teams[selectedTeamIdx]?.name ?? ''}
                        </strong>
                      )}
                    </span>
                    <span className="text-[11px] text-slate-500">Chỉ số sức mạnh 1–99</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-60 overflow-y-auto allow-touch-scroll pr-1">
                    {activeSeason.teams.map((t, i) => {
                      const picked = mode === 'ai' && selectedTeamIdx === i;
                      return (
                        <button
                          key={`${activeSeason.id}_${t.name}`}
                          type="button"
                          onClick={() => setSelectedTeamIdx(i)}
                          disabled={mode === 'local2p'}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                            picked
                              ? 'border-amber-400 bg-amber-500/20 text-white font-semibold'
                              : 'border-white/10 bg-[#080d14] text-slate-200 hover:bg-white/5 disabled:hover:bg-[#080d14]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <TeamBadge
                              name={t.name}
                              tag={t.tag}
                              colorHex={t.colorHex}
                              secondaryHex={t.secondaryHex}
                              logoUrl={t.logoUrl}
                              kind={activePreset.kind}
                              size={22}
                            />
                            <span className="truncate">{t.name}</span>
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                            {t.rating}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5" htmlFor="cup-name">
                        Tên giải đấu
                      </label>
                      <input
                        id="cup-name"
                        type="text"
                        maxLength={28}
                        value={cupName}
                        onChange={(e) => setCupName(e.target.value)}
                        placeholder="Cúp Pitchline"
                        className="w-full rounded-lg border border-white/15 bg-[#080d14] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-300 mb-1.5">Số đội tham gia</div>
                      <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#080d14] border border-white/10">
                        {SIZES.map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleSizeChange(n)}
                            className={`py-1.5 rounded-md text-xs font-bold tabular-nums transition-colors ${
                              size === n ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-slate-300">
                        Tên các đội ({size}) {mode === 'ai' ? '· Ô #1 là đội của bạn' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={handleShuffleNames}
                        className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 transition-colors"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        Xáo trộn
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto allow-touch-scroll pr-1">
                      {Array.from({ length: size }).map((_, i) => (
                        <div key={i} className="relative flex items-center">
                          <span className="absolute left-2.5 text-[10px] font-mono text-slate-500">
                            {i === 0 && mode === 'ai' ? 'BẠN' : String(i + 1).padStart(2, '0')}
                          </span>
                          <input
                            type="text"
                            maxLength={18}
                            value={teamNames[i] ?? ''}
                            onChange={(e) => {
                              const v = e.target.value;
                              setTeamNames((prev) => {
                                const copy = [...prev];
                                copy[i] = v;
                                return copy;
                              });
                            }}
                            className={`w-full rounded-md border bg-[#080d14] ${
                              i === 0 && mode === 'ai'
                                ? 'border-amber-400/50 pl-10 text-amber-200'
                                : 'border-white/12 pl-8 text-white'
                            } pr-2.5 py-2 text-xs focus:border-amber-400 focus:outline-none`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Footer CTA */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  Huỷ
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {activePreset && activeSeason
                    ? `Bắt đầu ${activePreset.shortName} ${activeSeason.id}`
                    : 'Bốc thăm chia cặp'}
                </button>
              </div>
            </div>
          ) : (
            /* Active Tournament View */
            <div className="space-y-4">
              {/* Top Action Bar / Champion Banner */}
              {champion ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/50 bg-amber-500/15 px-5 py-4">
                  <div className="flex items-center gap-3.5">
                    {renderBadge(champion, 44)}
                    <div>
                      <div className="text-xs font-semibold text-amber-300 uppercase tracking-wider">
                        Vô địch {tournament.name}
                      </div>
                      <div className="font-display text-3xl font-extrabold text-white">
                        {champion.name}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onLeaveTournament}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Đổi / Giải mới
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-white/10 bg-[#080d14] px-4 py-3">
                  <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
                    {nextPlayable ? (
                      <>
                        {renderBadge(getTeam(nextPlayable.homeTeamId), 20)}
                        <strong className="text-white truncate">
                          {getTeam(nextPlayable.homeTeamId)?.name}
                        </strong>
                        <span className="text-slate-500">vs</span>
                        {renderBadge(getTeam(nextPlayable.awayTeamId), 20)}
                        <strong className="text-white truncate">
                          {getTeam(nextPlayable.awayTeamId)?.name}
                        </strong>
                        <span className="text-slate-500 hidden sm:inline">
                          ({getMatchStageLabel(tournament, nextPlayable)})
                        </span>
                      </>
                    ) : eliminated ? (
                      <span>
                        Đội của bạn đã dừng bước — hãy mô phỏng các trận còn lại để xem đội vô địch.
                      </span>
                    ) : (
                      <span>Hãy mô phỏng các trận máy còn lại để sang vòng tiếp theo.</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {hasPendingAiMatch && (
                      <button
                        type="button"
                        onClick={onSimAllAiInRound}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                      >
                        <FastForward className="w-3.5 h-3.5" />
                        Mô phỏng vòng
                      </button>
                    )}
                    {hasPendingAiMatch && eliminated && (
                      <button
                        type="button"
                        onClick={onSimAllRemaining}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-white/15 transition-colors whitespace-nowrap"
                      >
                        Mô phỏng hết
                      </button>
                    )}
                    {nextPlayable && (
                      <button
                        type="button"
                        onClick={() => onPlayMatch(nextPlayable)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Đá ngay
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onLeaveTournament}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
                    >
                      Đổi / Giải mới
                    </button>
                  </div>
                </div>
              )}

              {/* View Tabs */}
              <div className="flex items-center gap-1 border-b border-white/10 overflow-x-auto">
                {tournament.formatType !== 'knockout' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTab('standings')}
                      className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                        tab === 'standings'
                          ? 'border-amber-400 text-white'
                          : 'border-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      {tournament.formatType === 'league' ? 'Bảng xếp hạng' : 'Bảng đấu'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('fixtures')}
                      className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                        tab === 'fixtures'
                          ? 'border-amber-400 text-white'
                          : 'border-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      Lịch thi đấu
                    </button>
                  </>
                )}
                {(tournament.formatType === 'knockout' || tournament.formatType === 'group_knockout') && (
                  <button
                    type="button"
                    onClick={() => setTab('bracket')}
                    className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                      tab === 'bracket'
                        ? 'border-amber-400 text-white'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    Vòng loại trực tiếp
                    {tournament.formatType === 'group_knockout' && tournament.knockoutSeeded && !champion && (
                      <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 align-middle" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab('teams')}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    tab === 'teams'
                      ? 'border-amber-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  Đội tham dự ({tournament.teams.length})
                </button>
              </div>

              {/* Tab Content: Standings */}
              {tab === 'standings' && tournament.formatType === 'league' && (
                <div className="space-y-2">
                  <div className="rounded-lg border border-white/10 bg-[#080d14] p-2 sm:p-3">
                    {renderStandingsTable(computeStandings(tournament), { isGroup: false })}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 px-1">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-sm bg-emerald-400" /> Vô địch
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-sm bg-sky-400" /> Top 4 (Champions League)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-sm bg-red-400/70" /> Nhóm xuống hạng
                    </span>
                    <span className="ml-auto text-slate-500">Thắng 3đ · Hoà 1đ · Thua 0đ</span>
                  </div>
                </div>
              )}

              {tab === 'standings' &&
                tournament.formatType === 'group_knockout' &&
                tournament.groupIds && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {tournament.groupIds.map((gid) => {
                        const rows = computeStandings(tournament, gid);
                        const hasMyTeam =
                          tournament.mode === 'ai' && rows.some((r) => r.team.isHuman);
                        return (
                          <div
                            key={gid}
                            className={`rounded-lg border bg-[#080d14] p-3 ${
                              hasMyTeam ? 'border-amber-400/45' : 'border-white/10'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                                Bảng {gid}
                              </span>
                              {hasMyTeam && (
                                <span className="text-[10px] font-semibold text-amber-300">
                                  Bảng của bạn
                                </span>
                              )}
                            </div>
                            {renderStandingsTable(rows, { isGroup: true })}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 px-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-sm bg-emerald-400" />{' '}
                        Top 2 vào {(tournament.groupIds?.length ?? 0) === 12 ? 'vòng 1/16' : 'vòng 1/8'}
                      </span>
                      {(tournament.bestThirdCount ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-sm bg-sky-400" />{' '}
                          {tournament.bestThirdCount} đội hạng 3 xuất sắc nhất
                        </span>
                      )}
                      <span className="ml-auto text-slate-500">
                        Vòng bảng hoà được 1 điểm (không đá luân lưu)
                      </span>
                    </div>
                  </div>
                )}

              {/* Tab Content: Fixtures */}
              {tab === 'fixtures' && tournament.formatType !== 'knockout' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewRound((r) => Math.max(0, r - 1))}
                        disabled={viewRound <= 0}
                        className="p-1.5 rounded-lg border border-white/15 bg-[#080d14] text-slate-300 hover:text-white disabled:opacity-35"
                        aria-label="Vòng trước"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="px-3 py-1 text-xs font-bold text-white tabular-nums min-w-[92px] text-center">
                        {tournament.formatType === 'league'
                          ? `Vòng ${viewRound + 1} / ${tournament.totalRounds}`
                          : `Lượt ${viewRound + 1} / 3`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewRound((r) => Math.min(maxFixtureRound, r + 1))}
                        disabled={viewRound >= maxFixtureRound}
                        className="p-1.5 rounded-lg border border-white/15 bg-[#080d14] text-slate-300 hover:text-white disabled:opacity-35"
                        aria-label="Vòng sau"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                    {tournament.formatType === 'group_knockout' && humanTeam?.groupId && (
                      <button
                        type="button"
                        onClick={() => setOnlyMyGroup((v) => !v)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          onlyMyGroup
                            ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                            : 'border-white/15 bg-[#080d14] text-slate-400 hover:text-white'
                        }`}
                      >
                        Chỉ bảng {humanTeam.groupId}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {tournament.matches
                      .filter((m) => {
                        const targetStage = tournament.formatType === 'league' ? 'league' : 'group';
                        if (m.stage !== targetStage) return false;
                        if (m.roundIndex !== viewRound) return false;
                        if (onlyMyGroup && humanTeam?.groupId && m.groupId !== humanTeam.groupId) {
                          return false;
                        }
                        return true;
                      })
                      .sort((a, b) =>
                        (a.groupId ?? '').localeCompare(b.groupId ?? '') || a.matchIndex - b.matchIndex,
                      )
                      .map((m) => renderMatchCard(m))}
                  </div>
                </div>
              )}

              {/* Tab Content: Knockout Bracket */}
              {tab === 'bracket' && (
                <div className="space-y-2">
                  {tournament.formatType === 'group_knockout' && !tournament.knockoutSeeded && (
                    <div className="rounded-lg border border-white/10 bg-[#080d14] px-4 py-2.5 text-xs text-slate-400">
                      Các cặp đấu vòng loại trực tiếp sẽ tự động được phân định ngay sau khi kết thúc tất cả các trận vòng bảng.
                    </div>
                  )}
                  <div className="overflow-x-auto allow-touch-scroll pb-2">
                    <div className="flex gap-4 min-w-max items-stretch">
                      {Array.from({ length: tournament.totalRounds }).map((_, rIdx) => {
                        const roundMatches = tournament.matches
                          .filter((m) => m.stage === 'knockout' && m.roundIndex === rIdx)
                          .sort((a, b) => a.matchIndex - b.matchIndex);
                        return (
                          <div key={rIdx} className="w-[215px] flex flex-col gap-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400 px-1 pb-1 border-b border-white/10">
                              {getKnockoutRoundLabel(rIdx, tournament.totalRounds)}
                            </div>
                            <div className="flex-1 flex flex-col justify-around gap-3 py-1">
                              {roundMatches.map((m) => renderMatchCard(m, true))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab Content: Participating Teams */}
              {tab === 'teams' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {tournament.teams
                    .slice()
                    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
                    .map((t) => {
                      const isMine = tournament.mode === 'ai' && t.isHuman;
                      return (
                        <div
                          key={t.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
                            isMine
                              ? 'border-amber-400/60 bg-amber-500/15'
                              : 'border-white/10 bg-[#080d14]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {renderBadge(t, 26)}
                            <div className="min-w-0">
                              <div
                                className={`text-xs font-semibold truncate ${
                                  isMine ? 'text-amber-200' : 'text-white'
                                }`}
                              >
                                {t.name}
                              </div>
                              <div className="text-[10px] text-slate-400 tabular-nums">
                                {t.groupId ? `Bảng ${t.groupId}` : 'Giải VĐQG / Cúp'}
                                {t.rating ? ` · ${t.rating}` : ''}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
