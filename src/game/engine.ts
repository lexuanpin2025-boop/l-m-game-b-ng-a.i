import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BALL_RADIUS,
  FIXED_DT,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  PITCH_HALF_LENGTH,
  createInitialMatchState,
  emptyInput,
  getPenaltyPositions,
  getPitchDims,
  resetMatch,
  stepMatchSimulation,
} from '../../shared/physics.ts';
import type {
  AiDifficulty,
  CameraPreset,
  GameMode,
  GoalEventInfo,
  LightingPreset,
  MatchFormat,
  MatchPhase,
  MatchState,
  MatchStats,
  PlayerInput,
  ShootoutState,
  SimEvent,
} from '../../shared/protocol.ts';
import { StadiumAudio } from './audio.ts';
import {
  buildBallRig,
  buildPlayerRig,
  buildStadium,
  disposeStadium,
  type BallRig,
  type PlayerRig,
  type StadiumRefs,
} from './models.ts';
import { createContactShadowTexture } from './textures.ts';

export interface HudSnapshot {
  phase: MatchPhase;
  mode: GameMode;
  format: MatchFormat;
  homeScore: number;
  awayScore: number;
  timeRemaining: number;
  lastGoal: GoalEventInfo | null;
  stats: MatchStats;
  stamina: number;
  activePlayerName: string;
  activePlayerNumber: number;
  activeTeam: 'home' | 'away';
  ballSpeedKmh: number;
  ballSpinDeg: number;
  muted: boolean;
  charge: number;
  p1HasBall: boolean;
  p2HasBall: boolean;
  shootout: ShootoutState | null;
}

interface Particle {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  scale: number;
}

const LIGHTING_CONFIGS: Record<
  LightingPreset,
  {
    bg: number;
    fogColor: number;
    fogDensity: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    rimColor: number;
    rimIntensity: number;
    floodEmissive: number;
    exposure: number;
  }
> = {
  dusk: {
    bg: 0x1c2840,
    fogColor: 0x243350,
    fogDensity: 0.0068,
    sunColor: 0xffd2a1,
    sunIntensity: 2.35,
    sunPos: [26, 28, 22],
    hemiSky: 0x7ba4e8,
    hemiGround: 0x26442c,
    hemiIntensity: 0.95,
    rimColor: 0x9cc7ff,
    rimIntensity: 0.9,
    floodEmissive: 2.6,
    exposure: 1.08,
  },
  day: {
    bg: 0x87b8e6,
    fogColor: 0xaed0ee,
    fogDensity: 0.0046,
    sunColor: 0xfff3dc,
    sunIntensity: 2.8,
    sunPos: [22, 42, 24],
    hemiSky: 0xc2e2ff,
    hemiGround: 0x3b6e42,
    hemiIntensity: 1.15,
    rimColor: 0xdceeff,
    rimIntensity: 0.55,
    floodEmissive: 0.25,
    exposure: 1.02,
  },
  night: {
    bg: 0x09101a,
    fogColor: 0x0d1724,
    fogDensity: 0.0085,
    sunColor: 0xeaf2ff,
    sunIntensity: 1.95,
    sunPos: [-20, 32, 26],
    hemiSky: 0x3e628e,
    hemiGround: 0x182b1e,
    hemiIntensity: 0.82,
    rimColor: 0xfff0cc,
    rimIntensity: 1.15,
    floodEmissive: 3.4,
    exposure: 1.12,
  },
};

// Reusable scratch math objects (zero GC in loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _offsetMat = new THREE.Matrix4();
const _color = new THREE.Color();

export class PitchlineEngine {
  private container: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private stadium: StadiumRefs;
  private stadiumFormat: MatchFormat = '3v3';
  private maxAniso = 1;
  private ballRig: BallRig;
  private shootoutTarget: THREE.Group;
  private shootoutTargetMat: THREE.MeshBasicMaterial;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private goalPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), PITCH_HALF_LENGTH);
  private playerRigs: PlayerRig[] = [];
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private audio = new StadiumAudio();

  // Particle InstancedMesh pool
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private readonly MAX_PARTICLES = 140;
  private trailTimer = 0;

  // Game state
  private state: MatchState;
  private targetOnlineState: MatchState | null = null;
  private mode: GameMode = 'attract';
  private paused = false;
  private localClientId = 'local1';
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onOnlineInput: ((inp: PlayerInput) => void) | null = null;
  private onOnlineSwitchSlot: (() => void) | null = null;

  // Visual / camera controls
  private lightingPreset: LightingPreset = 'dusk';
  private cameraPreset: CameraPreset = 'broadcast';
  private camPos = new THREE.Vector3(0, 17, 29);
  private camTarget = new THREE.Vector3(0, 0.8, 0);
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private elapsed = 0;
  private accumulator = 0;
  private hudEmitTimer = 0;
  private inputEmitTimer = 0;
  private frameId = 0;
  private lastFrameTime = 0;
  private disposed = false;

  // Input tracking
  private held = new Set<string>();
  private p1Just = { pass: false, lob: false, tackle: false, shootRelease: null as number | null };
  private p2Just = { pass: false, lob: false, tackle: false, shootRelease: null as number | null };
  private p1ChargeLocal = 0;
  private p2ChargeLocal = 0;
  private p1WasShoot = false;
  private p2WasShoot = false;
  private touchMove = { x: 0, z: 0 };
  private touchShootHeld = false;
  private touchSprint = false;
  private p1ShootAim: { x: number; z: number } | null = null;
  private p2TouchMove = { x: 0, z: 0 };
  private p2TouchSprint = false;
  private p2ShootAim: { x: number; z: number } | null = null;
  private autoSwitchCooldownP1 = 0;
  private autoSwitchCooldownP2 = 0;

  constructor(
    container: HTMLDivElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onOnlineInput?: (inp: PlayerInput) => void,
    onOnlineSwitchSlot?: () => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onOnlineInput = onOnlineInput ?? null;
    this.onOnlineSwitchSlot = onOnlineSwitchSlot ?? null;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1c2840);
    this.fog = new THREE.FogExp2(0x243350, 0.0068);
    this.scene.fog = this.fog;

    // Mandatory studio environment reflection (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.25, 300);
    this.camera.position.copy(this.camPos);

    // Warm/cool 3-point stadium lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x7ba4e8, 0x26442c, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd2a1, 2.35);
    this.sunLight.position.set(26, 28, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 92;
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 20;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x9cc7ff, 0.9);
    this.rimLight.position.set(-28, 18, -24);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.maxAniso = maxAniso;
    const shadowTex = createContactShadowTexture();

    // Stadium, ball, and players
    this.stadiumFormat = '3v3';
    this.stadium = buildStadium(maxAniso, this.isSoftwareGl, this.stadiumFormat);
    this.scene.add(this.stadium.group);

    this.state = createInitialMatchState('attract', 'pro', 180);
    this.ballRig = buildBallRig(maxAniso, shadowTex);
    this.scene.add(this.ballRig.group);
    this.scene.add(this.ballRig.shadow);
    this.scene.add(this.ballRig.heightRing);

    this.shootoutTarget = new THREE.Group();
    this.shootoutTargetMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      depthTest: false,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.44, 28), this.shootoutTargetMat);
    outerRing.rotation.y = Math.PI / 2;
    const centerDot = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), this.shootoutTargetMat);
    centerDot.rotation.y = Math.PI / 2;
    const tickH = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.06), this.shootoutTargetMat);
    tickH.rotation.y = Math.PI / 2;
    const tickV = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1.05), this.shootoutTargetMat);
    tickV.rotation.y = Math.PI / 2;
    this.shootoutTarget.add(outerRing, centerDot, tickH, tickV);
    this.shootoutTarget.renderOrder = 20;
    this.shootoutTarget.visible = false;
    this.scene.add(this.shootoutTarget);

    for (const p of this.state.players) {
      const rig = buildPlayerRig(p, shadowTex, maxAniso);
      this.playerRigs.push(rig);
      this.scene.add(rig.group);
    }

    // Instanced particle pool
    const partGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, this.MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color(0xffffff),
        scale: 0,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    this.applyLighting('dusk');
    this.syncVisualsFromState(0.016);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.emitHud();
    this.loop();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('pointerdown', this.handleFirstInteract, { passive: true });
    this.renderer.domElement.addEventListener('pointerdown', this.handleCanvasAim);
    this.renderer.domElement.addEventListener('pointermove', this.handleCanvasAimMove);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleFirstInteract = (): void => {
    this.audio.unlock();
  };

  private aimShootoutFromClientPoint(clientX: number, clientY: number): void {
    const so = this.state.shootout;
    if (this.state.phase !== 'shootout' || !so || so.subPhase !== 'aim') return;
    if (this.mode === 'online' || this.paused) return;
    // Allow aiming with mouse/touch only when a human controls the kicking team
    const isHumanKick =
      this.mode === 'local2p' || (this.mode === 'ai' && so.kickingTeam === 'home');
    if (!isHumanKick) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hit = _v1;
    if (this.raycaster.ray.intersectPlane(this.goalPlane, hit)) {
      so.aimZ = Math.max(-GOAL_HALF_WIDTH + 0.35, Math.min(GOAL_HALF_WIDTH - 0.35, hit.z));
      so.aimY = Math.max(0.36, Math.min(GOAL_HEIGHT - 0.32, hit.y));
    }
  }

  private handleCanvasAim = (e: PointerEvent): void => {
    this.aimShootoutFromClientPoint(e.clientX, e.clientY);
  };

  private handleCanvasAimMove = (e: PointerEvent): void => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    this.aimShootoutFromClientPoint(e.clientX, e.clientY);
  };

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = (): void => {
    this.held.clear();
    this.p1WasShoot = false;
    this.p2WasShoot = false;
    this.p1ChargeLocal = 0;
    this.p2ChargeLocal = 0;
    this.touchMove.x = 0;
    this.touchMove.z = 0;
    this.touchShootHeld = false;
    this.touchSprint = false;
    this.p1ShootAim = null;
    this.p2TouchMove.x = 0;
    this.p2TouchMove.z = 0;
    this.p2TouchSprint = false;
    this.p2ShootAim = null;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    this.audio.unlock();
    const code = e.code;

    if (
      (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(code) &&
        this.mode !== 'attract') ||
      (code === 'Enter' && this.mode === 'local2p')
    ) {
      e.preventDefault();
    }

    const wasHeld = this.held.has(code);
    this.held.add(code);

    if (wasHeld || this.paused) return;

    // P1 edge actions
    if (code === 'KeyE' || code === 'KeyJ') this.p1Just.pass = true;
    if (code === 'KeyF' || code === 'KeyK') this.p1Just.lob = true;
    if (code === 'KeyC' || code === 'KeyL') this.p1Just.tackle = true;
    if (code === 'KeyQ') this.switchActivePlayer();

    // P2 edge actions (Local 2P)
    if (code === 'Slash' || code === 'Numpad1') this.p2Just.pass = true;
    if (code === 'Period' || code === 'Numpad2') this.p2Just.lob = true;
    if (code === 'Comma' || code === 'Numpad3') this.p2Just.tackle = true;
    if (code === 'KeyM' || code === 'Semicolon' || code === 'Numpad4') this.switchTeamPlayer(2);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    this.held.delete(code);

    if (code === 'Space' && this.p1WasShoot) {
      this.p1Just.shootRelease = Math.max(0.18, this.p1ChargeLocal);
      this.p1WasShoot = false;
      this.p1ChargeLocal = 0;
    }
    if ((code === 'Enter' || code === 'Numpad0') && this.p2WasShoot && this.mode === 'local2p') {
      this.p2Just.shootRelease = Math.max(0.18, this.p2ChargeLocal);
      this.p2WasShoot = false;
      this.p2ChargeLocal = 0;
    }
  };

  public switchActivePlayer(): void {
    if (this.mode === 'online') {
      this.onOnlineSwitchSlot?.();
      return;
    }
    this.switchTeamPlayer(1);
  }

  public switchTeamPlayer(player: 1 | 2): void {
    // In local 2P mode, each human is fixed to their own single player (teammate is always AI)
    if (this.mode === 'local2p') return;
    if (this.mode !== 'ai' && this.mode !== 'practice') return;
    if (player !== 1) return;
    const team = this.state.players.filter((p) => p.active && p.team === 'home' && p.role !== 'keeper');
    if (team.length < 2) return;
    const current = team.find((p) => p.controllerId === 'local1');
    const next = team.find((p) => p.id !== current?.id);
    if (current && next) {
      const prevName = next.name;
      next.name = current.name;
      current.name = prevName;
      current.isBot = true;
      current.controllerId = null;
      current.charge = 0;
      next.isBot = false;
      next.controllerId = 'local1';
      this.autoSwitchCooldownP1 = 0.65;
      this.emitHud();
    }
  }

  private autoSwitchClosestTeammate(
    teamSide: 'home' | 'away',
    controllerId: 'local1' | 'local2',
    localCharge: number,
  ): boolean {
    const outfield = this.state.players.filter(
      (p) => p.active && p.team === teamSide && p.role !== 'keeper',
    );
    if (outfield.length < 2) return false;

    const current = outfield.find((p) => p.controllerId === controllerId);
    const b = this.state.ball;

    // Predict slightly ahead so control shifts crisply to the receiver on passes
    const predX = b.x + b.vx * 0.14;
    const predZ = b.z + b.vz * 0.14;

    if (!current) {
      let best = outfield[0];
      let bestDist = Math.hypot(best.x - predX, best.z - predZ);
      for (let i = 1; i < outfield.length; i++) {
        const d = Math.hypot(outfield[i].x - predX, outfield[i].z - predZ);
        if (d < bestDist) {
          best = outfield[i];
          bestDist = d;
        }
      }
      best.isBot = false;
      best.controllerId = controllerId;
      return true;
    }

    // Never steal control while actively shooting, tackling, or dribbling right on the ball
    if (current.charge > 0.05 || localCharge > 0.05 || current.tackleTimer > 0) return false;
    const currentRawDist = Math.hypot(current.x - b.x, current.z - b.z);
    if (currentRawDist < 1.15) return false;

    const currentPredDist = Math.hypot(current.x - predX, current.z - predZ);
    const ballSpeed = Math.hypot(b.vx, b.vz);

    let best = current;
    let bestPredDist = currentPredDist;
    let ballMovingTowardBest = false;

    for (const p of outfield) {
      if (p.id === current.id) continue;
      // Only consider AI-controlled teammates (never steal another human's slot)
      if (p.controllerId && p.controllerId !== controllerId) continue;
      const d = Math.hypot(p.x - predX, p.z - predZ);
      if (d < bestPredDist) {
        bestPredDist = d;
        best = p;
        if (ballSpeed > 2.0) {
          const toX = p.x - b.x;
          const toZ = p.z - b.z;
          const toLen = Math.hypot(toX, toZ) || 1;
          ballMovingTowardBest = (b.vx * toX + b.vz * toZ) / (ballSpeed * toLen) > 0.55;
        } else {
          ballMovingTowardBest = false;
        }
      }
    }

    if (best.id === current.id) return false;

    // Hysteresis prevents jitter when two teammates are equidistant, while keeping passes instant
    const margin = ballMovingTowardBest ? 0.45 : 1.05;
    if (bestPredDist >= currentPredDist - margin) return false;

    const swappedName = best.name;
    best.name = current.name;
    current.name = swappedName;
    current.isBot = true;
    current.controllerId = null;
    current.charge = 0;
    best.isBot = false;
    best.controllerId = controllerId;
    return true;
  }

  private updateAutoSwitch(dt: number): void {
    this.autoSwitchCooldownP1 = Math.max(0, this.autoSwitchCooldownP1 - dt);
    this.autoSwitchCooldownP2 = Math.max(0, this.autoSwitchCooldownP2 - dt);

    if (this.state.format === '1v1') return;
    if (this.state.phase !== 'playing') return;
    if (this.mode !== 'ai' && this.mode !== 'practice' && this.mode !== 'local2p') return;

    if (this.autoSwitchCooldownP1 <= 0) {
      if (this.autoSwitchClosestTeammate('home', 'local1', this.p1ChargeLocal)) {
        this.autoSwitchCooldownP1 = 0.26;
      }
    }
    if (this.mode === 'local2p' && this.autoSwitchCooldownP2 <= 0) {
      if (this.autoSwitchClosestTeammate('away', 'local2', this.p2ChargeLocal)) {
        this.autoSwitchCooldownP2 = 0.26;
      }
    }
  }

  private ensureStadiumFormat(format: MatchFormat): void {
    const needCompact = format === '1v1';
    const hasCompact = this.stadiumFormat === '1v1';
    const { halfLength } = getPitchDims(format);
    this.goalPlane.constant = halfLength;
    if (needCompact === hasCompact) return;

    this.scene.remove(this.stadium.group);
    disposeStadium(this.stadium);
    this.stadiumFormat = format;
    this.stadium = buildStadium(this.maxAniso, this.isSoftwareGl, format);
    this.scene.add(this.stadium.group);
    this.applyLighting(this.lightingPreset);
  }

  public startLocalMode(
    mode: 'ai' | 'local2p' | 'practice' | 'attract',
    difficulty: AiDifficulty,
    duration: number,
    format: MatchFormat = '1v1',
    allowDraw: boolean = false,
  ): void {
    this.audio.unlock();
    this.mode = mode;
    this.localClientId = 'local1';
    this.paused = false;
    this.targetOnlineState = null;
    this.ensureStadiumFormat(format);
    this.state = createInitialMatchState(mode, difficulty, duration, format, allowDraw);
    if (mode === 'practice') {
      this.state.players[3].x = 18;
      this.state.players[4].x = 18;
    }
    this.shakeIntensity = 0;
    this.hitstopTimer = 0;
    this.autoSwitchCooldownP1 = 0;
    this.autoSwitchCooldownP2 = 0;
    this.stadium.crowdCheer = 0;
    if (mode !== 'attract') {
      this.audio.playEvent({ type: 'whistle', x: 0, y: 1, z: 0, intensity: 0.75 });
    }
    this.emitHud();
  }

  public restartLocalMatch(): void {
    if (this.mode === 'online') return;
    resetMatch(this.state);
    this.paused = false;
    this.autoSwitchCooldownP1 = 0;
    this.autoSwitchCooldownP2 = 0;
    this.stadium.crowdCheer = 0;
    this.audio.playEvent({ type: 'whistle', x: 0, y: 1, z: 0, intensity: 0.75 });
    this.emitHud();
  }

  public enterOnlineMatch(clientId: string, initialState?: MatchState): void {
    this.audio.unlock();
    this.mode = 'online';
    this.localClientId = clientId;
    this.paused = false;
    if (initialState) {
      this.ensureStadiumFormat(initialState.format);
      this.state = structuredClone(initialState);
      this.targetOnlineState = structuredClone(initialState);
    }
    this.emitHud();
  }

  public receiveOnlineState(state: MatchState): void {
    if (this.mode !== 'online') return;
    this.ensureStadiumFormat(state.format);
    this.targetOnlineState = state;
    this.state.phase = state.phase;
    this.state.timeRemaining = state.timeRemaining;
    this.state.homeScore = state.homeScore;
    this.state.awayScore = state.awayScore;
    this.state.stats = state.stats;
    this.state.lastGoal = state.lastGoal;
    this.state.shootout = state.shootout;
    this.state.kickoffTeam = state.kickoffTeam;
    this.state.matchDuration = state.matchDuration;
    this.state.format = state.format;
    this.state.difficulty = state.difficulty;
  }

  public receiveEvents(events: SimEvent[]): void {
    for (const ev of events) {
      this.handleSimEvent(ev);
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.handleBlur();
  }

  public setLighting(preset: LightingPreset): void {
    this.lightingPreset = preset;
    this.applyLighting(preset);
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.emitHud();
    return muted;
  }

  public setPlayerTouchMove(player: 1 | 2, x: number, z: number): void {
    const cx = Math.max(-1, Math.min(1, x));
    const cz = Math.max(-1, Math.min(1, z));
    if (player === 1) {
      this.touchMove.x = cx;
      this.touchMove.z = cz;
    } else {
      this.p2TouchMove.x = cx;
      this.p2TouchMove.z = cz;
    }
  }

  public setPlayerTouchSprint(player: 1 | 2, sprinting: boolean): void {
    if (player === 1) this.touchSprint = sprinting;
    else this.p2TouchSprint = sprinting;
  }

  public triggerPlayerShoot(player: 1 | 2, power: number): void {
    this.audio.unlock();
    const p = Math.max(0.25, Math.min(1, power));
    if (player === 1) {
      this.p1ShootAim =
        Math.hypot(this.touchMove.x, this.touchMove.z) > 0.08
          ? { x: this.touchMove.x, z: this.touchMove.z }
          : null;
      this.touchShootHeld = false;
      this.p1WasShoot = false;
      this.p1ChargeLocal = 0;
      this.p1Just.shootRelease = p;
    } else {
      this.p2ShootAim =
        Math.hypot(this.p2TouchMove.x, this.p2TouchMove.z) > 0.08
          ? { x: this.p2TouchMove.x, z: this.p2TouchMove.z }
          : null;
      this.p2WasShoot = false;
      this.p2ChargeLocal = 0;
      this.p2Just.shootRelease = p;
    }
  }

  public triggerPlayerTackle(player: 1 | 2): void {
    this.audio.unlock();
    if (player === 1) this.p1Just.tackle = true;
    else this.p2Just.tackle = true;
  }

  public triggerPlayerPass(player: 1 | 2): void {
    this.audio.unlock();
    if (player === 1) this.p1Just.pass = true;
    else this.p2Just.pass = true;
  }

  public setTouchMove(x: number, z: number): void {
    this.setPlayerTouchMove(1, x, z);
  }

  public setTouchSprint(sprinting: boolean): void {
    this.setPlayerTouchSprint(1, sprinting);
  }

  public setTouchShootHeld(held: boolean): void {
    this.audio.unlock();
    if (held) {
      this.touchShootHeld = true;
      this.p1WasShoot = true;
    } else if (this.touchShootHeld) {
      this.triggerPlayerShoot(1, Math.max(0.22, this.p1ChargeLocal));
    }
  }

  public triggerTouchAction(action: 'shoot' | 'pass' | 'lob' | 'tackle' | 'switch'): void {
    this.audio.unlock();
    if (action === 'shoot') this.triggerPlayerShoot(1, 0.85);
    else if (action === 'pass') this.p1Just.pass = true;
    else if (action === 'lob') this.p1Just.lob = true;
    else if (action === 'tackle') this.p1Just.tackle = true;
    else if (action === 'switch') this.switchActivePlayer();
  }

  private applyLighting(preset: LightingPreset): void {
    const cfg = LIGHTING_CONFIGS[preset];
    (this.scene.background as THREE.Color).setHex(cfg.bg);
    this.fog.color.setHex(cfg.fogColor);
    this.fog.density = cfg.fogDensity;
    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.sunLight.position.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.rimLight.color.setHex(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;
    this.stadium.floodlightHeads.emissiveIntensity = cfg.floodEmissive;
    this.renderer.toneMappingExposure = cfg.exposure;
  }

  private readP1Input(dt: number): PlayerInput {
    let mx = this.touchMove.x;
    let mz = this.touchMove.z;
    const useArrowsForP1 = this.mode !== 'local2p';

    if (this.held.has('KeyA') || (useArrowsForP1 && this.held.has('ArrowLeft'))) mx -= 1;
    if (this.held.has('KeyD') || (useArrowsForP1 && this.held.has('ArrowRight'))) mx += 1;
    if (this.held.has('KeyW') || (useArrowsForP1 && this.held.has('ArrowUp'))) mz -= 1;
    if (this.held.has('KeyS') || (useArrowsForP1 && this.held.has('ArrowDown'))) mz += 1;

    const shootHeld = this.held.has('Space') || this.touchShootHeld;
    if (shootHeld) {
      this.p1WasShoot = true;
      this.p1ChargeLocal = Math.min(1, this.p1ChargeLocal + dt * 1.45);
    }

    let curl = 0;
    if (this.held.has('KeyZ')) curl -= 1;
    if (this.held.has('KeyX')) curl += 1;

    const useShootAim =
      typeof this.p1Just.shootRelease === 'number' &&
      this.p1ShootAim !== null &&
      Math.hypot(mx, mz) < 0.08;
    const finalMx = useShootAim ? this.p1ShootAim!.x : mx;
    const finalMz = useShootAim ? this.p1ShootAim!.z : mz;

    const inp: PlayerInput = {
      moveX: Math.max(-1, Math.min(1, finalMx)),
      moveZ: Math.max(-1, Math.min(1, finalMz)),
      sprint: this.touchSprint || this.held.has('ShiftLeft') || (useArrowsForP1 && this.held.has('ShiftRight')),
      shootHeld,
      shootRelease: this.p1Just.shootRelease ?? undefined,
      passPressed: this.p1Just.pass,
      lobPressed: this.p1Just.lob,
      tacklePressed: this.p1Just.tackle,
      curl,
    };

    this.p1Just.pass = false;
    this.p1Just.lob = false;
    this.p1Just.tackle = false;
    this.p1Just.shootRelease = null;
    this.p1ShootAim = null;
    return inp;
  }

  private readP2Input(dt: number): PlayerInput {
    let mx = this.p2TouchMove.x;
    let mz = this.p2TouchMove.z;
    if (this.held.has('ArrowLeft')) mx -= 1;
    if (this.held.has('ArrowRight')) mx += 1;
    if (this.held.has('ArrowUp')) mz -= 1;
    if (this.held.has('ArrowDown')) mz += 1;

    const shootHeld = this.held.has('Enter') || this.held.has('Numpad0');
    if (shootHeld) {
      this.p2WasShoot = true;
      this.p2ChargeLocal = Math.min(1, this.p2ChargeLocal + dt * 1.45);
    }

    const useShootAim =
      typeof this.p2Just.shootRelease === 'number' &&
      this.p2ShootAim !== null &&
      Math.hypot(mx, mz) < 0.08;
    const finalMx = useShootAim ? this.p2ShootAim!.x : mx;
    const finalMz = useShootAim ? this.p2ShootAim!.z : mz;

    const inp: PlayerInput = {
      moveX: Math.max(-1, Math.min(1, finalMx)),
      moveZ: Math.max(-1, Math.min(1, finalMz)),
      sprint: this.p2TouchSprint || this.held.has('ShiftRight'),
      shootHeld,
      shootRelease: this.p2Just.shootRelease ?? undefined,
      passPressed: this.p2Just.pass,
      lobPressed: this.p2Just.lob,
      tacklePressed: this.p2Just.tackle,
      curl: 0,
    };
    this.p2Just.pass = false;
    this.p2Just.lob = false;
    this.p2Just.tackle = false;
    this.p2Just.shootRelease = null;
    this.p2ShootAim = null;
    return inp;
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed: number,
    upBias: number,
    life: number,
    scale: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.MAX_PARTICLES && spawned < count; i++) {
      const pt = this.particles[i];
      if (!pt.active) {
        pt.active = true;
        pt.life = life * (0.65 + Math.random() * 0.55);
        pt.maxLife = pt.life;
        pt.pos.set(x, y, z);
        const a = Math.random() * Math.PI * 2;
        const r = (0.3 + Math.random() * 0.9) * speed;
        pt.vel.set(Math.cos(a) * r, upBias + Math.random() * speed * 0.7, Math.sin(a) * r);
        pt.color.setHex(colorHex);
        pt.scale = scale * (0.7 + Math.random() * 0.6);
        spawned++;
      }
    }
  }

  private handleSimEvent(ev: SimEvent): void {
    if (this.mode !== 'attract') {
      this.audio.playEvent(ev);
    }

    switch (ev.type) {
      case 'kick':
        this.spawnParticles(ev.x, Math.max(0.08, ev.y), ev.z, 10, 0x3b8c42, 4.2 * ev.intensity, 2.5, 0.45, 0.9);
        if (ev.intensity > 0.78) {
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.035);
        }
        break;
      case 'tackle':
        this.spawnParticles(ev.x, 0.1, ev.z, 12, 0x4f913d, 3.6, 1.8, 0.5, 1.0);
        break;
      case 'bounce':
        this.spawnParticles(ev.x, 0.05, ev.z, 5, 0x2f7537, 2.0 * ev.intensity, 1.4, 0.3, 0.65);
        break;
      case 'post':
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
        this.spawnParticles(ev.x, ev.y, ev.z, 16, 0xfef08a, 6.5, 2.2, 0.38, 0.75);
        break;
      case 'net': {
        const net = this.stadium.goalNets.find((n) => (ev.x > 0 ? n.side === 1 : n.side === -1));
        if (net) {
          net.rippleTime = 0;
          net.rippleStrength = Math.max(net.rippleStrength, ev.intensity * 1.15);
          net.impactLocal.set(ev.z, ev.y - 1.32, 0);
        }
        break;
      }
      case 'save':
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        this.spawnParticles(ev.x, ev.y, ev.z, 10, 0xfde047, 4.0, 2.0, 0.4, 0.7);
        this.stadium.crowdCheer = Math.max(this.stadium.crowdCheer, 0.55);
        break;
      case 'goal':
        this.shakeIntensity = 0.65;
        this.hitstopTimer = 0.055;
        this.stadium.crowdCheer = 1.0;
        {
          const color1 = ev.team === 'home' ? 0xef4444 : 0x3b82f6;
          this.spawnParticles(ev.x, 2.2, ev.z, 28, color1, 9.5, 6.5, 1.8, 1.35);
          this.spawnParticles(ev.x, 2.2, ev.z, 20, 0xfacc15, 8.2, 7.2, 1.9, 1.15);
        }
        this.emitHud();
        break;
      case 'fulltime':
        this.stadium.crowdCheer = 0.85;
        this.emitHud();
        break;
    }
  }

  private updateGoalNets(dt: number): void {
    for (const net of this.stadium.goalNets) {
      if (net.rippleStrength < 0.01) continue;
      net.rippleTime += dt;
      net.rippleStrength *= Math.exp(-3.2 * dt);

      const posAttr = net.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = net.basePositions;

      for (let i = 0; i < posAttr.count; i++) {
        const ix = i * 3;
        const bx = base[ix];
        const by = base[ix + 1];
        const bz = base[ix + 2];
        const dist = Math.hypot(bz - net.impactLocal.x, by - net.impactLocal.y);
        const wave = Math.sin(dist * 2.4 - net.rippleTime * 19) * Math.exp(-dist * 0.42);
        arr[ix] = bx + net.side * Math.max(-0.08, wave * 0.65 * net.rippleStrength);
      }
      posAttr.needsUpdate = true;
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      dirty = true;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      pt.vel.y -= 13.5 * dt;
      pt.pos.addScaledVector(pt.vel, dt);
      if (pt.pos.y < 0.04) {
        pt.pos.y = 0.04;
        pt.vel.y *= -0.35;
        pt.vel.x *= 0.7;
        pt.vel.z *= 0.7;
      }
      const alpha = pt.life / pt.maxLife;
      const s = pt.scale * alpha;
      _mat4.compose(pt.pos, _q1.identity(), _v1.set(s, s, s));
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, pt.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private syncVisualsFromState(dt: number): void {
    // Interpolate online state smoothly at 60fps
    if (this.mode === 'online' && this.targetOnlineState) {
      const t = 1 - Math.exp(-18 * dt);
      const tb = this.targetOnlineState.ball;
      const b = this.state.ball;
      if (Math.hypot(tb.x - b.x, tb.z - b.z) > 8) {
        Object.assign(b, tb);
      } else {
        b.x += (tb.x - b.x) * t;
        b.y += (tb.y - b.y) * t;
        b.z += (tb.z - b.z) * t;
        b.vx = tb.vx;
        b.vy = tb.vy;
        b.vz = tb.vz;
        b.wx = tb.wx;
        b.wy = tb.wy;
        b.wz = tb.wz;
        _q1.set(b.qx, b.qy, b.qz, b.qw).slerp(new THREE.Quaternion(tb.qx, tb.qy, tb.qz, tb.qw), t);
        b.qx = _q1.x;
        b.qy = _q1.y;
        b.qz = _q1.z;
        b.qw = _q1.w;
      }

      for (let i = 0; i < this.state.players.length; i++) {
        const p = this.state.players[i];
        const tp = this.targetOnlineState.players[i];
        if (!tp) continue;
        p.x += (tp.x - p.x) * t;
        p.z += (tp.z - p.z) * t;
        p.vx = tp.vx;
        p.vz = tp.vz;
        p.yaw += Math.atan2(Math.sin(tp.yaw - p.yaw), Math.cos(tp.yaw - p.yaw)) * t;
        p.stamina = tp.stamina;
        p.charge = tp.charge;
        p.kickTimer = tp.kickTimer;
        p.tackleTimer = tp.tackleTimer;
        p.diveTimer = tp.diveTimer;
        p.diveDir = tp.diveDir;
        p.runPhase = tp.runPhase;
        p.active = tp.active;
        p.controllerId = tp.controllerId;
        p.isBot = tp.isBot;
        p.name = tp.name;
      }
    }

    // Sync ball
    const b = this.state.ball;
    this.ballRig.group.position.set(b.x, b.y, b.z);
    this.ballRig.mesh.quaternion.set(b.qx, b.qy, b.qz, b.qw);
    const height = Math.max(0, b.y - BALL_RADIUS);
    const shadowScale = THREE.MathUtils.clamp(1 + height * 0.25, 1, 2.3);
    this.ballRig.shadow.position.set(b.x, 0.026, b.z);
    this.ballRig.shadow.scale.setScalar(shadowScale);
    this.ballRig.shadowMat.opacity = THREE.MathUtils.clamp(0.62 - height * 0.09, 0.14, 0.62);

    // Height drop indicator ring when ball is high
    this.ballRig.heightRing.position.set(b.x, 0.03, b.z);
    this.ballRig.heightRingMat.opacity = height > 0.65 ? THREE.MathUtils.clamp((height - 0.65) * 0.22, 0, 0.55) : 0;

    // Penalty shootout 2D goal aim crosshair
    const so = this.state.shootout;
    if (this.state.phase === 'shootout' && so && so.subPhase === 'aim') {
      const isHumanKick =
        this.mode === 'local2p' ||
        (this.mode === 'ai' && so.kickingTeam === 'home') ||
        this.mode === 'online';
      const { halfLength } = getPitchDims(this.state.format);
      this.shootoutTarget.visible = isHumanKick;
      this.shootoutTargetMat.color.setHex(so.kickingTeam === 'home' ? 0xfacc15 : 0x38bdf8);
      this.shootoutTarget.position.set(halfLength - 0.14, so.aimY, so.aimZ);
      const pulse = 0.94 + Math.sin(this.elapsed * 6) * 0.08;
      this.shootoutTarget.scale.setScalar(pulse);
    } else {
      this.shootoutTarget.visible = false;
    }

    // Ball air trail for hard curled shots
    const bSpeed = Math.hypot(b.vx, b.vy, b.vz);
    if (bSpeed > 15.5) {
      this.trailTimer += dt;
      if (this.trailTimer > 0.022) {
        this.trailTimer = 0;
        const isSpinning = Math.abs(b.wy) > 6.5;
        this.spawnParticles(b.x, b.y, b.z, 1, isSpinning ? 0xfbbf24 : 0xffffff, 0.35, 0.05, 0.26, 0.62);
      }
    }

    // Sync all player rigs with articulated kinematics (hide inactive slots for 1v1 / 2v2!)
    for (let i = 0; i < this.state.players.length; i++) {
      const p = this.state.players[i];
      const rig = this.playerRigs[i];
      rig.group.visible = p.active;
      if (!p.active) continue;
      rig.group.position.set(p.x, 0, p.z);
      rig.bodyPivot.rotation.order = 'YXZ';
      rig.bodyPivot.rotation.set(0, p.yaw, 0);

      const speed = Math.hypot(p.vx, p.vz);
      const runAmp = THREE.MathUtils.clamp(speed / 7.5, 0, 1.05);

      if (p.diveTimer > 0) {
        // Horizontal athletic goalkeeper dive!
        rig.bodyPivot.position.y = 0.65 + Math.sin(p.diveTimer * 5.2) * 0.35;
        rig.bodyPivot.rotation.x = p.diveDir * 1.15;
        rig.leftArm.rotation.z = 2.6;
        rig.rightArm.rotation.z = 2.6;
        rig.leftLeg.rotation.z = 0.25;
        rig.rightLeg.rotation.z = -0.25;
      } else if (p.tackleTimer > 0) {
        // Low committed slide tackle
        rig.bodyPivot.position.y = 0.08;
        rig.bodyPivot.rotation.z = 0.92;
        rig.bodyPivot.rotation.x = 0;
        rig.rightLeg.rotation.z = -0.82;
        rig.leftLeg.rotation.z = 0.45;
        rig.leftArm.rotation.z = -0.6;
        rig.rightArm.rotation.z = 0.8;
      } else if (this.state.phase === 'goal' && this.state.lastGoal?.team === p.team) {
        // Joyful goal celebration jump!
        const jump = Math.abs(Math.sin(this.elapsed * 7 + p.slotIndex));
        rig.bodyPivot.position.y = jump * 0.52;
        rig.bodyPivot.rotation.x = 0;
        rig.bodyPivot.rotation.z = 0;
        rig.leftArm.rotation.z = 2.4;
        rig.rightArm.rotation.z = 2.4;
        rig.leftLeg.rotation.z = -0.25 * jump;
        rig.rightLeg.rotation.z = 0.25 * jump;
      } else {
        // Standard athletic running stride + kick swing!
        rig.bodyPivot.position.y = Math.abs(Math.sin(p.runPhase * 2)) * 0.065 * runAmp;
        rig.bodyPivot.rotation.x = 0;
        rig.bodyPivot.rotation.z = -0.14 * runAmp; // forward sprint lean

        const swing = Math.sin(p.runPhase) * 0.72 * runAmp;
        if (p.kickTimer > 0) {
          // Powerful follow-through swing!
          const kickArc = Math.sin((p.kickTimer / 0.26) * Math.PI);
          rig.rightLeg.rotation.z = kickArc * 1.35;
          rig.leftLeg.rotation.z = -0.35 * kickArc;
          rig.leftArm.rotation.z = 0.85 * kickArc;
          rig.rightArm.rotation.z = -0.65 * kickArc;
        } else {
          rig.leftLeg.rotation.z = swing;
          rig.rightLeg.rotation.z = -swing;
          rig.leftArm.rotation.z = -swing * 0.75;
          rig.rightArm.rotation.z = swing * 0.75;
        }
      }

      // Highlight local active human players
      const isLocalHuman =
        (this.mode === 'ai' || this.mode === 'practice') && p.controllerId === 'local1'
          ? true
          : this.mode === 'local2p' && (p.controllerId === 'local1' || p.controllerId === 'local2')
            ? true
            : this.mode === 'online' && p.controllerId === this.localClientId;

      rig.selectRing.visible = isLocalHuman;
      if (isLocalHuman) {
        const displayCharge =
          this.mode === 'online' && p.controllerId === this.localClientId
            ? Math.max(p.charge, this.p1ChargeLocal)
            : p.controllerId === 'local2'
              ? Math.max(p.charge, this.p2ChargeLocal)
              : Math.max(p.charge, this.p1ChargeLocal);

        if (displayCharge > 0.04) {
          rig.chargeArcPivot.rotation.y = p.yaw;
          rig.chargeArc.scale.set(0.5 + displayCharge * 1.35, 1, 1);
          rig.chargeArcMat.opacity = 0.92;
          rig.chargeArcMat.color.setHex(
            displayCharge > 0.75 ? 0xef4444 : displayCharge > 0.42 ? 0xf59e0b : 0xfde047,
          );
        } else {
          rig.chargeArcMat.opacity = 0;
        }
      } else {
        rig.chargeArcMat.opacity = 0;
      }
    }

    // Sway corner flags gently & scroll LED boards subtly
    this.stadium.adBoardTex.offset.x = (this.elapsed * 0.045) % 1;
    for (let i = 0; i < this.stadium.cornerFlags.length; i++) {
      this.stadium.cornerFlags[i].rotation.y = Math.sin(this.elapsed * 2.8 + i) * 0.35 + 0.4;
    }

    // Crowd cheer bounce animation
    this.stadium.crowdCheer = Math.max(0, this.stadium.crowdCheer - dt * 0.35);
    const cheerAmt = 0.03 + this.stadium.crowdCheer * 0.24;
    for (let i = 0; i < this.stadium.crowdBaseMatrices.length; i++) {
      const bounce = Math.abs(Math.sin(this.elapsed * (3.5 + this.stadium.crowdCheer * 6) + this.stadium.crowdPhases[i])) * cheerAmt;
      _offsetMat.makeTranslation(0, bounce, 0);
      _mat4.multiplyMatrices(_offsetMat, this.stadium.crowdBaseMatrices[i]);
      this.stadium.crowdMesh.setMatrixAt(i, _mat4);
    }
    this.stadium.crowdMesh.instanceMatrix.needsUpdate = true;

    this.updateGoalNets(dt);
    this.updateParticles(dt);
  }

  private updateCamera(dt: number): void {
    const b = this.state.ball;
    let desiredPos = _v1;
    let desiredTarget = _v2;
    let targetFov = 44;

    const { halfLength } = getPitchDims(this.state.format);
    const isSmall = this.state.format === '1v1';
    const aspect = this.camera.aspect || 1.6;
    const isPortrait = aspect < 1.0;
    const isUltraPortrait = aspect < 0.65;
    const isShortLandscape = !isPortrait && this.renderer.domElement.clientHeight < 520;

    if (this.mode === 'attract') {
      // Sweeping cinematic live stadium broadcast pan for Title Screen
      const a = this.elapsed * 0.14;
      const distBoost = isPortrait ? 1.28 : 1.0;
      desiredPos.set(
        Math.sin(a) * (isPortrait ? 14 : 18) + b.x * 0.25,
        (13.5 + Math.cos(a * 0.7) * 2.2) * (isPortrait ? 1.18 : 1.0),
        (26 + Math.cos(a) * 5) * distBoost,
      );
      desiredTarget.set(b.x * 0.45, 1.0, b.z * 0.35);
      targetFov = isPortrait ? 54 : 42;
    } else if (this.state.phase === 'shootout') {
      // Stable centered behind-the-penalty-spot angle so Left/Right aiming feels rock solid!
      const { spotX } = getPenaltyPositions(this.state.format);
      desiredPos.set(
        spotX - (isSmall ? 6.8 : 7.8) - (isPortrait ? 1.3 : 0),
        (isSmall ? 3.6 : 4.0) + (isPortrait ? 0.5 : 0),
        0,
      );
      desiredTarget.set(halfLength, isPortrait ? 1.05 : 1.25, 0);
      targetFov = isUltraPortrait ? 66 : isPortrait ? 60 : isShortLandscape ? 46 : 44;
    } else if (this.cameraPreset === 'pro') {
      // Dramatic low-angle over-the-shoulder chase behind active player
      const myP =
        this.state.players.find((p) => p.controllerId === this.localClientId) ?? this.state.players[0];
      const attackDir = myP.team === 'home' ? 1 : -1;
      desiredPos.set(
        myP.x - attackDir * (isSmall ? 8.2 : 11.5) * (isPortrait ? 1.18 : 1.0),
        (isSmall ? 4.6 : 6.2) * (isPortrait ? 1.22 : 1.0),
        myP.z * 0.72 + (isPortrait ? 1.0 : 2.0),
      );
      desiredTarget.set(myP.x + attackDir * (isSmall ? 4.5 : 5.2) + b.x * 0.3, 1.1, b.z * 0.6);
      targetFov = (isPortrait ? 60 : 50) + Math.min(8, Math.hypot(b.vx, b.vz) * 0.16);
    } else if (this.cameraPreset === 'tactical') {
      // High panoramic tactical view
      desiredPos.set(
        b.x * 0.3,
        (isSmall ? 18 : 29) * (isPortrait ? 1.32 : 1.0),
        (isSmall ? 14 : 24) * (isPortrait ? 1.25 : 1.0),
      );
      desiredTarget.set(b.x * 0.35, 0.2, b.z * 0.25);
      targetFov = isUltraPortrait ? 58 : isPortrait ? 52 : 40;
    } else {
      // Classic TV Broadcast sideline camera (auto-adapts for portrait & short landscape phones!)
      const edgeFactor = Math.abs(b.x) / halfLength;
      const portraitBoost = aspect < 1.15 ? Math.min(1.85, 1.18 / Math.max(0.46, aspect)) : 1.0;
      const landscapePad = isShortLandscape ? 1.08 : 1.0;
      const camScale = isSmall ? 0.62 : 1.0;
      desiredPos.set(
        b.x * (isPortrait ? 0.76 : 0.52),
        (16.5 - edgeFactor * 1.4) * camScale * (1 + (portraitBoost - 1) * 0.42) * landscapePad,
        (27.5 + edgeFactor * 1.5) * camScale * (1 + (portraitBoost - 1) * 0.55) * landscapePad,
      );
      // Offset target slightly lower (closer to bottom touchline) on portrait so touch pad doesn't hide play
      desiredTarget.set(
        b.x * (isPortrait ? 0.82 : 0.62),
        isPortrait ? 0.2 : 0.6,
        b.z * 0.38 + (isPortrait ? 1.3 : 0),
      );
      targetFov =
        (isUltraPortrait ? 58 : isPortrait ? 53 : 42) + Math.min(6, Math.hypot(b.vx, b.vz) * 0.14);
    }

    // Ensure Pro & Tactical cams stay readable on narrow portrait screens
    if (this.mode !== 'attract' && this.cameraPreset !== 'broadcast' && isPortrait) {
      targetFov = Math.min(70, targetFov + 4);
    }

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, desiredPos.x, 4.6, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, desiredPos.y, 4.6, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, desiredPos.z, 4.6, dt);

    this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, desiredTarget.x, 6.2, dt);
    this.camTarget.y = THREE.MathUtils.damp(this.camTarget.y, desiredTarget.y, 6.2, dt);
    this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, desiredTarget.z, 6.2, dt);

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.0, dt);
      this.camera.updateProjectionMatrix();
    }

    // Decaying camera shake on heavy strikes, crossbar clangs & goals
    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.01) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-8.5 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camTarget.x, this.camTarget.y, this.camTarget.z);
  }

  private emitHud(): void {
    const myP =
      this.state.players.find((p) =>
        this.mode === 'online' ? p.controllerId === this.localClientId : p.controllerId === 'local1',
      ) ?? this.state.players[0];

    const b = this.state.ball;
    const isNearBall = (cid: string) => {
      const pl = this.state.players.find((p) => p.active && p.controllerId === cid);
      return Boolean(pl && Math.hypot(b.x - pl.x, b.z - pl.z) < 2.25 && b.y < 1.75);
    };
    const so = this.state.shootout;
    const isShootout = this.state.phase === 'shootout' && Boolean(so);
    const p1HasBall = isShootout
      ? Boolean(so && so.subPhase === 'aim' && so.kickingTeam === 'home')
      : myP.active && Math.hypot(b.x - myP.x, b.z - myP.z) < 2.25 && b.y < 1.75;
    const p2HasBall = isShootout
      ? Boolean(so && so.subPhase === 'aim' && so.kickingTeam === 'away')
      : isNearBall('local2');

    this.onHudUpdate({
      phase: this.state.phase,
      mode: this.mode,
      format: this.state.format,
      homeScore: this.state.homeScore,
      awayScore: this.state.awayScore,
      timeRemaining: this.state.timeRemaining,
      lastGoal: this.state.lastGoal,
      stats: this.state.stats,
      stamina: myP.stamina,
      activePlayerName: myP.name,
      activePlayerNumber: myP.number,
      activeTeam: myP.team,
      ballSpeedKmh: Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6),
      ballSpinDeg: Math.round(Math.min(48, Math.abs(b.wy) * 1.45)),
      muted: this.audio.isMuted(),
      charge: Math.max(myP.charge, this.p1ChargeLocal),
      p1HasBall,
      p2HasBall,
      shootout: so
        ? {
            ...so,
            homeKicks: [...so.homeKicks],
            awayKicks: [...so.awayKicks],
          }
        : null,
    });
  }

  private loop = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;
    this.elapsed += rawDt;

    if (!this.paused) {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= rawDt;
      } else if (this.mode === 'online') {
        this.inputEmitTimer += rawDt;
        const p1 = this.readP1Input(rawDt);
        const urgent = p1.passPressed || p1.lobPressed || p1.tacklePressed || typeof p1.shootRelease === 'number';
        if (urgent || this.inputEmitTimer >= 0.033) {
          this.inputEmitTimer = 0;
          this.onOnlineInput?.(p1);
        }
      } else {
        this.accumulator += rawDt;
        while (this.accumulator >= FIXED_DT) {
          this.accumulator -= FIXED_DT;
          const humanInputs: Record<string, PlayerInput> = {};
          if (this.mode !== 'attract') {
            humanInputs.local1 = this.readP1Input(FIXED_DT);
            if (this.mode === 'local2p') {
              humanInputs.local2 = this.readP2Input(FIXED_DT);
            }
          } else {
            humanInputs.local1 = emptyInput();
          }
          this.updateAutoSwitch(FIXED_DT);
          const events = stepMatchSimulation(this.state, humanInputs, FIXED_DT);
          if (events.length > 0) {
            this.receiveEvents(events);
          }
        }
      }

      this.syncVisualsFromState(rawDt);
      this.updateCamera(rawDt);
    }

    this.hudEmitTimer += rawDt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointerdown', this.handleFirstInteract);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleCanvasAim);
    this.renderer.domElement.removeEventListener('pointermove', this.handleCanvasAimMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.audio.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
