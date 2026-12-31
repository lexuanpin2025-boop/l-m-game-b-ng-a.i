import { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Play, RefreshCw, Users, X } from 'lucide-react';
import type { AiDifficulty, MatchFormat, RoomSummary, Team } from '../../shared/protocol.ts';

interface OpenRoomItem {
  code: string;
  format?: MatchFormat;
  players: number;
  maxPlayers: number;
  phase: string;
  difficulty: AiDifficulty;
}

const FORMAT_OPTIONS: { value: MatchFormat; label: string; sub: string; maxPlayers: number }[] = [
  { value: '1v1', label: '1v1', sub: '2 người + TM AI', maxPlayers: 2 },
  { value: '2v2', label: '2v2', sub: 'Đồng đội + TM AI', maxPlayers: 4 },
];

const DIFF_LABEL: Record<AiDifficulty, string> = {
  casual: 'Dễ',
  pro: 'Vừa',
  elite: 'Khó',
};

interface MultiplayerModalProps {
  connected: boolean;
  pingMs: number;
  clientId: string | null;
  room: RoomSummary | null;
  error: string | null;
  playerName: string;
  defaultFormat?: MatchFormat;
  onNameChange: (name: string) => void;
  onCreateRoom: (difficulty: AiDifficulty, duration: number, format: MatchFormat) => void;
  onJoinRoom: (code: string) => void;
  onQuickMatch: (format: MatchFormat) => void;
  onLeaveRoom: () => void;
  onSwitchTeam: (team: Team) => void;
  onUpdateSettings: (difficulty: AiDifficulty, duration: number, format: MatchFormat) => void;
  onStartMatch: () => void;
  onClose: () => void;
}

export function MultiplayerModal({
  connected,
  pingMs,
  clientId,
  room,
  error,
  playerName,
  defaultFormat = '1v1',
  onNameChange,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
  onLeaveRoom,
  onSwitchTeam,
  onUpdateSettings,
  onStartMatch,
  onClose,
}: MultiplayerModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [format, setFormat] = useState<MatchFormat>(defaultFormat);
  const [difficulty, setDifficulty] = useState<AiDifficulty>('pro');
  const [duration, setDuration] = useState(180);
  const [copied, setCopied] = useState(false);
  const [openRooms, setOpenRooms] = useState<OpenRoomItem[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  useEffect(() => {
    setFormat(defaultFormat);
  }, [defaultFormat]);

  const fetchRooms = () => {
    setLoadingRooms(true);
    fetch('/api/rooms')
      .then((r) => r.json())
      .then((d: { rooms?: OpenRoomItem[] }) => {
        if (Array.isArray(d.rooms)) setOpenRooms(d.rooms);
      })
      .catch(() => {})
      .finally(() => setLoadingRooms(false));
  };

  useEffect(() => {
    if (!room) fetchRooms();
  }, [room]);

  const isHost = room && clientId && room.hostId === clientId;

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const homeMembers = room ? room.members.filter((m) => m.team === 'home') : [];
  const awayMembers = room ? room.members.filter((m) => m.team === 'away') : [];
  const myTeam = room?.members.find((m) => m.clientId === clientId)?.team ?? null;
  const perTeam = room ? (room.format === '1v1' ? 1 : room.format === '2v2' ? 2 : 3) : 2;
  const hasKeeper = true;
  const outfieldPerTeam = room?.format === '1v1' ? 1 : 2;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 pointer-events-auto"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
      }}
    >
      <div className="modal-short-scroll w-full max-w-xl max-h-[92dvh] flex flex-col rounded-xl border border-white/15 bg-[#0e1622] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="modal-short-pad flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-white/10 shrink-0">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white">
              {room ? `Phòng ${room.code}` : 'Chơi trực tuyến'}
            </h2>
            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
              {connected ? `Đã kết nối · ${pingMs > 0 ? `${pingMs} ms` : 'Sẵn sàng'}` : 'Đang kết nối máy chủ...'}
              {room ? ` · ${room.format} · ${room.members.length}/${room.maxPlayers} người` : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Đóng phòng chơi trực tuyến"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto allow-touch-scroll">
          {error && (
            <div className="rounded-lg border border-red-400/35 bg-red-950/60 px-4 py-2.5 text-sm text-red-200">
              {error}
            </div>
          )}

          {!room ? (
            <>
              {/* Display name */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300" htmlFor="mp-player-name">
                  Tên người chơi
                </label>
                <input
                  id="mp-player-name"
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => onNameChange(e.target.value)}
                  placeholder="Nhập tên của bạn"
                  className="w-full rounded-lg border border-white/15 bg-[#080d14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {/* Match format selector */}
              <div>
                <div className="text-xs font-medium text-slate-300 mb-1.5">Thể thức thi đấu</div>
                <div className="grid grid-cols-2 gap-2">
                  {FORMAT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setFormat(opt.value)}
                      className={`rounded-lg border px-3 py-2 text-center transition-colors ${
                        format === opt.value
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-white/10 bg-[#080d14] text-slate-400 hover:text-white hover:border-white/25'
                      }`}
                    >
                      <div className="font-display text-lg font-bold leading-tight">{opt.label}</div>
                      <div className={`text-[11px] tabular-nums ${format === opt.value ? 'text-amber-300' : 'text-slate-500'}`}>
                        {opt.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  onClick={() => onQuickMatch(format)}
                  className="flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Ghép nhanh ({format})
                </button>
                <button
                  onClick={() => onCreateRoom(difficulty, duration, format)}
                  className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/10 px-4 py-3 text-sm font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  <Users className="w-4 h-4" />
                  Tạo phòng {format}
                </button>
              </div>

              {/* Room settings for new room */}
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="text-xs text-slate-400 mb-1.5">Cấp độ AI bù</div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#080d14] border border-white/10">
                    {(['casual', 'pro', 'elite'] as AiDifficulty[]).map((d) => (
                      <button
                        key={d}
                        onClick={() => setDifficulty(d)}
                        className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                          difficulty === d ? 'bg-slate-200 text-slate-950' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {DIFF_LABEL[d]}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-1.5">Thời lượng trận</div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#080d14] border border-white/10">
                    {[120, 180, 300].map((sec) => (
                      <button
                        key={sec}
                        onClick={() => setDuration(sec)}
                        className={`py-1.5 rounded-md text-xs font-medium tabular-nums transition-colors ${
                          duration === sec ? 'bg-slate-200 text-slate-950' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {sec / 60}p
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Join by code */}
              <div className="pt-2 border-t border-white/10">
                <div className="text-xs font-medium text-slate-300 mb-2">Vào phòng bằng mã</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="ABC123"
                    className="flex-1 rounded-lg border border-white/15 bg-[#080d14] px-3.5 py-2.5 text-sm font-mono tracking-widest text-white uppercase placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    onClick={() => {
                      if (joinCode.length === 6) onJoinRoom(joinCode);
                    }}
                    disabled={joinCode.length !== 6}
                    className="rounded-lg bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    Vào
                  </button>
                </div>
              </div>

              {/* Live open rooms */}
              <div className="pt-2 border-t border-white/10">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-300">Phòng đang mở</span>
                  <button
                    onClick={fetchRooms}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                    Làm mới
                  </button>
                </div>
                {openRooms.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">Chưa có phòng nào đang mở. Hãy tạo phòng và chia sẻ mã cho bạn bè.</p>
                ) : (
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {openRooms.map((r) => (
                      <div
                        key={r.code}
                        className="flex items-center justify-between rounded-lg bg-[#080d14] border border-white/10 px-3.5 py-2"
                      >
                        <div className="text-xs tabular-nums">
                          <span className="font-mono font-semibold text-white tracking-wider">{r.code}</span>
                          <span className="mx-2 text-slate-600">·</span>
                          <span className="text-amber-300 font-semibold">{r.format ?? '2v2'}</span>
                          <span className="mx-2 text-slate-600">·</span>
                          <span className="text-slate-300">{r.players}/{r.maxPlayers}</span>
                          <span className="mx-2 text-slate-600">·</span>
                          <span className="text-slate-400">{DIFF_LABEL[r.difficulty]}</span>
                        </div>
                        <button
                          onClick={() => onJoinRoom(r.code)}
                          className="text-xs font-semibold text-amber-400 hover:text-amber-300"
                        >
                          Vào
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Inside Room Lobby */
            <div className="space-y-5">
              <div className="flex items-center justify-between rounded-lg bg-[#080d14] border border-white/10 px-4 py-3">
                <div>
                  <div className="text-xs text-slate-400">
                    Chia sẻ mã phòng · {room.format} ({room.maxPlayers} người)
                  </div>
                  <div className="font-mono text-2xl font-bold tracking-[0.2em] text-amber-400">{room.code}</div>
                </div>
                <button
                  onClick={copyCode}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Đã sao chép' : 'Sao chép'}
                </button>
              </div>

              {/* Teams Roster */}
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 sm:gap-4">
                <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg font-bold text-red-400 tabular-nums">
                      Đội Đỏ <span className="text-xs font-sans font-normal text-slate-400">{homeMembers.length}/{perTeam}</span>
                    </span>
                    {myTeam !== 'home' && homeMembers.length < perTeam && (
                      <button
                        onClick={() => onSwitchTeam('home')}
                        className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        Chọn
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5 text-sm">
                    {homeMembers.map((m) => (
                      <div key={m.clientId} className="flex items-center justify-between text-white">
                        <span className="truncate">{m.name}</span>
                        <span className="text-xs text-slate-400 ml-2 shrink-0">
                          {m.clientId === room.hostId ? 'Chủ phòng' : 'Khách'}
                        </span>
                      </div>
                    ))}
                    {Array.from({ length: Math.max(0, outfieldPerTeam - homeMembers.length) }).map((_, i) => (
                      <div key={i} className="text-xs text-slate-500">Trống · AI thay</div>
                    ))}
                    {hasKeeper && (
                      <div className="text-xs text-slate-500 border-t border-white/5 pt-1">Thủ môn AI</div>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-blue-500/30 bg-blue-950/20 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg font-bold text-blue-400 tabular-nums">
                      Đội Xanh <span className="text-xs font-sans font-normal text-slate-400">{awayMembers.length}/{perTeam}</span>
                    </span>
                    {myTeam !== 'away' && awayMembers.length < perTeam && (
                      <button
                        onClick={() => onSwitchTeam('away')}
                        className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        Chọn
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5 text-sm">
                    {awayMembers.map((m) => (
                      <div key={m.clientId} className="flex items-center justify-between text-white">
                        <span className="truncate">{m.name}</span>
                        <span className="text-xs text-slate-400 ml-2 shrink-0">
                          {m.clientId === room.hostId ? 'Chủ phòng' : 'Khách'}
                        </span>
                      </div>
                    ))}
                    {Array.from({ length: Math.max(0, outfieldPerTeam - awayMembers.length) }).map((_, i) => (
                      <div key={i} className="text-xs text-slate-500">Trống · AI thay</div>
                    ))}
                    {hasKeeper && (
                      <div className="text-xs text-slate-500 border-t border-white/5 pt-1">Thủ môn AI</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Host Settings */}
              {isHost && (
                <div className="space-y-3 pt-1">
                  <div>
                    <div className="text-xs text-slate-400 mb-1.5">Thể thức thi đấu</div>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#080d14] border border-white/10">
                      {FORMAT_OPTIONS.map((opt) => {
                        const tooSmall = opt.maxPlayers < room.members.length;
                        return (
                          <button
                            key={opt.value}
                            disabled={tooSmall}
                            onClick={() => onUpdateSettings(room.difficulty, room.matchDuration, opt.value)}
                            className={`py-1.5 rounded-md text-xs font-medium tabular-nums transition-colors ${
                              room.format === opt.value
                                ? 'bg-amber-500 text-slate-950 font-semibold'
                                : tooSmall
                                  ? 'text-slate-600 cursor-not-allowed'
                                  : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {opt.label} · {opt.maxPlayers} người
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs text-slate-400 mb-1.5">Độ khó AI</div>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#080d14] border border-white/10">
                        {(['casual', 'pro', 'elite'] as AiDifficulty[]).map((d) => (
                          <button
                            key={d}
                            onClick={() => onUpdateSettings(d, room.matchDuration, room.format)}
                            className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                              room.difficulty === d ? 'bg-slate-200 text-slate-950' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {DIFF_LABEL[d]}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400 mb-1.5">Thời lượng trận</div>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#080d14] border border-white/10">
                        {[120, 180, 300].map((sec) => (
                          <button
                            key={sec}
                            onClick={() => onUpdateSettings(room.difficulty, sec, room.format)}
                            className={`py-1.5 rounded-md text-xs font-medium tabular-nums transition-colors ${
                              room.matchDuration === sec ? 'bg-slate-200 text-slate-950' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {sec / 60}p
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                <button
                  onClick={onLeaveRoom}
                  className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  Rời phòng
                </button>
                {isHost ? (
                  <button
                    onClick={onStartMatch}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Bắt đầu trận
                  </button>
                ) : (
                  <span className="text-sm text-slate-400">Đang chờ chủ phòng bắt đầu</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
