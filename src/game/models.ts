import * as THREE from 'three';
import {
  BALL_RADIUS,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  POST_RADIUS,
  getPitchDims,
} from '../../shared/physics.ts';
import type { MatchFormat, PlayerState } from '../../shared/protocol.ts';
import {
  createAdBoardTexture,
  createContactShadowTexture,
  createGoalNetTexture,
  createJerseyNumberTexture,
  createPitchTextures,
  createSoccerBallTextures,
} from './textures.ts';

export interface GoalNetController {
  mesh: THREE.Mesh;
  basePositions: Float32Array;
  side: -1 | 1;
  rippleTime: number;
  rippleStrength: number;
  impactLocal: THREE.Vector3;
}

export interface StadiumRefs {
  group: THREE.Group;
  floodlightHeads: THREE.MeshStandardMaterial;
  adBoardTex: THREE.CanvasTexture;
  cornerFlags: THREE.Mesh[];
  crowdMesh: THREE.InstancedMesh;
  crowdBaseMatrices: THREE.Matrix4[];
  crowdPhases: Float32Array;
  goalNets: GoalNetController[];
  crowdCheer: number;
}

export interface PlayerRig {
  id: string;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  shadow: THREE.Mesh;
  selectRing: THREE.Mesh;
  selectRingMat: THREE.MeshBasicMaterial;
  chargeArc: THREE.Mesh;
  chargeArcMat: THREE.MeshBasicMaterial;
  chargeArcPivot: THREE.Group;
  headMat: THREE.MeshStandardMaterial;
}

export interface BallRig {
  group: THREE.Group;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  heightRing: THREE.Mesh;
  heightRingMat: THREE.MeshBasicMaterial;
}

const SKIN_TONES = ['#f0c7a0', '#d8a274', '#9e6842', '#5f3b22'];
const HAIR_COLORS = ['#1d1814', '#4e3522', '#8f693b', '#c69a57'];

function buildGoalFrame(
  side: -1 | 1,
  netTex: THREE.CanvasTexture,
  halfLength: number,
): { group: THREE.Group; netCtrl: GoalNetController } {
  const g = new THREE.Group();
  const gx = side * halfLength;
  const backDir = side;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    roughness: 0.34,
    metalness: 0.42,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x26313e,
    roughness: 0.65,
    metalness: 0.55,
  });

  // Front posts
  const postGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_HEIGHT, 16);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(gx, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH);
  leftPost.castShadow = true;
  g.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(gx, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH);
  rightPost.castShadow = true;
  g.add(rightPost);

  // Crossbar
  const barGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_HALF_WIDTH * 2 + POST_RADIUS * 2, 16);
  barGeo.rotateX(Math.PI / 2);
  const crossbar = new THREE.Mesh(barGeo, postMat);
  crossbar.position.set(gx, GOAL_HEIGHT, 0);
  crossbar.castShadow = true;
  g.add(crossbar);

  // Corner elbow spheres for seamless welded frame
  const elbowGeo = new THREE.SphereGeometry(POST_RADIUS * 1.05, 12, 12);
  const elbowL = new THREE.Mesh(elbowGeo, postMat);
  elbowL.position.set(gx, GOAL_HEIGHT, -GOAL_HALF_WIDTH);
  g.add(elbowL);
  const elbowR = new THREE.Mesh(elbowGeo, postMat);
  elbowR.position.set(gx, GOAL_HEIGHT, GOAL_HALF_WIDTH);
  g.add(elbowR);

  // Curved TubeGeometry back stanchions
  for (const zs of [-1, 1]) {
    const zPos = zs * GOAL_HALF_WIDTH;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(gx, GOAL_HEIGHT, zPos),
      new THREE.Vector3(gx + backDir * (GOAL_DEPTH * 0.78), GOAL_HEIGHT * 0.92, zPos),
      new THREE.Vector3(gx + backDir * GOAL_DEPTH, GOAL_HEIGHT * 0.45, zPos),
      new THREE.Vector3(gx + backDir * GOAL_DEPTH, 0.04, zPos),
      new THREE.Vector3(gx, 0.04, zPos),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.042, 8, false);
    const tube = new THREE.Mesh(tubeGeo, baseMat);
    tube.castShadow = true;
    g.add(tube);
  }

  // Rear ground anchor bar
  const rearBarGeo = new THREE.CylinderGeometry(0.042, 0.042, GOAL_HALF_WIDTH * 2, 10);
  rearBarGeo.rotateX(Math.PI / 2);
  const rearBar = new THREE.Mesh(rearBarGeo, baseMat);
  rearBar.position.set(gx + backDir * GOAL_DEPTH, 0.04, 0);
  g.add(rearBar);

  // Rippling diamond mesh net (back wall + sides + roof combined into one dynamic PlaneGeometry box-like net)
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.76,
    alphaTest: 0.05,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
    depthWrite: false,
  });

  // Back net panel with high subdivision for realistic rippling wave!
  const backGeo = new THREE.PlaneGeometry(GOAL_HALF_WIDTH * 2, GOAL_HEIGHT, 16, 10);
  backGeo.rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  const backNet = new THREE.Mesh(backGeo, netMat);
  backNet.position.set(gx + backDir * GOAL_DEPTH, GOAL_HEIGHT / 2, 0);
  g.add(backNet);

  // Side net panels
  const sideGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT, 6, 6);
  const leftNet = new THREE.Mesh(sideGeo, netMat);
  leftNet.position.set(gx + backDir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH);
  g.add(leftNet);

  const rightNet = new THREE.Mesh(sideGeo, netMat);
  rightNet.position.set(gx + backDir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, GOAL_HALF_WIDTH);
  g.add(rightNet);

  // Roof net panel
  const roofGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HALF_WIDTH * 2, 6, 10);
  roofGeo.rotateX(Math.PI / 2);
  const roofNet = new THREE.Mesh(roofGeo, netMat);
  roofNet.position.set(gx + backDir * (GOAL_DEPTH / 2), GOAL_HEIGHT, 0);
  g.add(roofNet);

  const basePositions = new Float32Array(backGeo.attributes.position.array);
  const netCtrl: GoalNetController = {
    mesh: backNet,
    basePositions,
    side,
    rippleTime: 0,
    rippleStrength: 0,
    impactLocal: new THREE.Vector3(),
  };

  return { group: g, netCtrl };
}

function buildFloodlightPylon(
  x: number,
  z: number,
  headMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.lookAt(0, 6, 0);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4654,
    roughness: 0.45,
    metalness: 0.78,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x2a313a,
    roughness: 0.85,
    metalness: 0.1,
  });

  // Concrete plinth base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 1.8, 8), baseMat);
  plinth.position.y = 0.9;
  g.add(plinth);

  // Tapered main steel mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.62, 23.5, 10), steelMat);
  mast.position.y = 12.8;
  mast.castShadow = false;
  g.add(mast);

  // Structural cross-brace collar rings
  const ringGeo = new THREE.TorusGeometry(0.55, 0.08, 6, 12);
  ringGeo.rotateX(Math.PI / 2);
  for (let h = 8; h <= 20; h += 6) {
    const r = new THREE.Mesh(ringGeo, steelMat);
    r.position.y = h;
    r.scale.setScalar(1 - (h - 8) * 0.025);
    g.add(r);
  }

  // Angled floodlight rack frame
  const rack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 0.45), steelMat);
  rack.position.set(0, 24.4, 0.65);
  rack.rotation.x = 0.34;
  g.add(rack);

  // Glowing lamp bank panel
  const lamps = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 2.3), headMat);
  lamps.position.set(0, 24.3, 0.9);
  lamps.rotation.x = 0.34;
  g.add(lamps);

  // Hood visor
  const visor = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 1.0), steelMat);
  visor.position.set(0, 25.8, 0.95);
  visor.rotation.x = 0.34;
  g.add(visor);

  return g;
}

export function buildStadium(
  maxAniso: number,
  isSoftwareGl: boolean,
  format: MatchFormat = '3v3',
): StadiumRefs {
  const group = new THREE.Group();
  const { halfLength, halfWidth } = getPitchDims(format);
  const isCompact = format === '1v1';

  // Extended surrounding landscape plane (no floating void box!)
  const surroundGeo = new THREE.PlaneGeometry(360, 360);
  surroundGeo.rotateX(-Math.PI / 2);
  const surroundMat = new THREE.MeshStandardMaterial({
    color: 0x16241a,
    roughness: 0.96,
    metalness: 0.0,
  });
  const surround = new THREE.Mesh(surroundGeo, surroundMat);
  surround.position.y = -0.18;
  group.add(surround);

  // Track/concrete stadium apron around pitch
  const apronGeo = new THREE.PlaneGeometry(halfLength * 2 + 12, halfWidth * 2 + 12);
  apronGeo.rotateX(-Math.PI / 2);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x26313d,
    roughness: 0.88,
    metalness: 0.08,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.y = -0.05;
  apron.receiveShadow = true;
  group.add(apron);

  // High-resolution mowed grass pitch
  const { map: pitchMap, bumpMap: pitchBump, roughnessMap: pitchRough } = createPitchTextures(
    maxAniso,
    halfLength,
    halfWidth,
  );
  const pitchW = halfLength * 2 + 4.8;
  const pitchD = halfWidth * 2 + 4.4;
  const pitchGeo = new THREE.PlaneGeometry(pitchW, pitchD);
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: pitchMap,
    bumpMap: pitchBump,
    bumpScale: 0.035,
    roughnessMap: pitchRough,
    roughness: 0.92,
    metalness: 0.0,
  });
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.receiveShadow = true;
  group.add(pitch);

  // Low perimeter LED advertising boards framing the pitch
  const adBoardTex = createAdBoardTexture(maxAniso);
  const adMat = new THREE.MeshStandardMaterial({
    map: adBoardTex,
    emissive: 0xffffff,
    emissiveMap: adBoardTex,
    emissiveIntensity: 0.35,
    roughness: 0.42,
    metalness: 0.25,
  });
  const adBackMat = new THREE.MeshStandardMaterial({
    color: 0x161f2a,
    roughness: 0.72,
    metalness: 0.35,
  });
  const boardH = 0.82;
  const boardD = 0.28;

  // North & South sideline boards
  const longBoardGeo = new THREE.BoxGeometry(halfLength * 2 + 0.6, boardH, boardD);
  const boardMaterials = [adBackMat, adBackMat, adBackMat, adBackMat, adMat, adMat];
  for (const zs of [-1, 1]) {
    const b = new THREE.Mesh(longBoardGeo, boardMaterials);
    b.position.set(0, boardH / 2, zs * (halfWidth + boardD / 2 + 0.12));
    b.receiveShadow = true;
    group.add(b);
  }

  // East & West end-line boards split around the goal mouths
  const segLen = halfWidth - GOAL_HALF_WIDTH - 0.1;
  const shortBoardGeo = new THREE.BoxGeometry(boardD, boardH, segLen);
  const shortMaterials = [adMat, adMat, adBackMat, adBackMat, adBackMat, adBackMat];
  for (const xs of [-1, 1]) {
    for (const zs of [-1, 1]) {
      const sb = new THREE.Mesh(shortBoardGeo, shortMaterials);
      sb.position.set(
        xs * (halfLength + boardD / 2 + 0.12),
        boardH / 2,
        zs * (GOAL_HALF_WIDTH + segLen / 2 + 0.1),
      );
      sb.receiveShadow = true;
      group.add(sb);
    }
  }

  // Corner flags (4 corners with swaying cloth)
  const cornerFlags: THREE.Mesh[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.2 });
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const poleGeo = new THREE.CylinderGeometry(0.032, 0.036, 1.45, 8);
  const flagGeo = new THREE.PlaneGeometry(0.45, 0.3, 4, 1);
  flagGeo.translate(0.225, 0, 0);

  for (const xs of [-1, 1]) {
    for (const zs of [-1, 1]) {
      const corner = new THREE.Group();
      corner.position.set(xs * halfLength, 0, zs * halfWidth);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 0.725;
      corner.add(pole);
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(0, 1.28, 0);
      corner.add(flag);
      cornerFlags.push(flag);
      group.add(corner);
    }
  }

  // Goals with dynamic rippling nets
  const netTex = createGoalNetTexture(maxAniso);
  const goalHome = buildGoalFrame(-1, netTex, halfLength);
  const goalAway = buildGoalFrame(1, netTex, halfLength);
  group.add(goalHome.group);
  group.add(goalAway.group);

  // Team technical dugouts / benches along far sideline
  const dugoutMat = new THREE.MeshStandardMaterial({ color: 0x1e2834, roughness: 0.65, metalness: 0.4 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.12,
    metalness: 0.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.35 : 0.42,
    depthWrite: false,
  });
  const dugoutW = isCompact ? 4.0 : 5.6;
  for (const teamSide of [-1, 1]) {
    const dg = new THREE.Group();
    dg.position.set(teamSide * (isCompact ? 4.6 : 8.2), 0, -halfWidth - 2.6);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(dugoutW, 0.14, 1.8), dugoutMat);
    roof.position.y = 2.15;
    dg.add(roof);
    const back = new THREE.Mesh(new THREE.BoxGeometry(dugoutW, 2.15, 0.14), glassMat);
    back.position.set(0, 1.08, -0.82);
    dg.add(back);
    const benchSeat = new THREE.Mesh(
      new THREE.BoxGeometry(dugoutW - 0.6, 0.16, 0.55),
      new THREE.MeshStandardMaterial({ color: teamSide < 0 ? 0xb91c1c : 0x1d4ed8, roughness: 0.5 }),
    );
    benchSeat.position.set(0, 0.52, -0.2);
    dg.add(benchSeat);
    group.add(dg);
  }

  // Grand stepped stadium bowl tiers (4 sides + roof canopy fascia)
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x2f3946,
    roughness: 0.88,
    metalness: 0.08,
  });
  const tierAccentMat = new THREE.MeshStandardMaterial({
    color: 0x1c2530,
    roughness: 0.6,
    metalness: 0.3,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x1f2833,
    roughness: 0.48,
    metalness: 0.55,
  });

  const tiers = 6;
  const stepH = 1.05;
  const stepD = 1.45;
  const crowdSlots: { x: number; y: number; z: number; yaw: number; color: THREE.Color }[] = [];
  const seatColors = [
    new THREE.Color('#dc2626'),
    new THREE.Color('#f8fafc'),
    new THREE.Color('#2563eb'),
    new THREE.Color('#f59e0b'),
    new THREE.Color('#334155'),
    new THREE.Color('#0f172a'),
  ];

  // Long side grandstands (-Z far side & +Z near low stand so broadcast camera stays completely unobstructed!)
  const longLen = halfLength * 2 + 12;
  for (let t = 0; t < tiers; t++) {
    const zOffset = halfWidth + 4.4 + t * stepD;
    const h = (t + 1) * stepH;
    // Far stand (-Z): tall grand tier
    const farStep = new THREE.Mesh(new THREE.BoxGeometry(longLen, stepH, stepD + 0.05), concreteMat);
    farStep.position.set(0, h - stepH / 2, -zOffset);
    farStep.receiveShadow = true;
    group.add(farStep);

    // Populate far stand crowd
    for (let x = -longLen / 2 + 2; x <= longLen / 2 - 2; x += 1.45) {
      if (Math.random() < 0.78) {
        crowdSlots.push({
          x: x + (Math.random() - 0.5) * 0.4,
          y: h,
          z: -zOffset + (Math.random() - 0.5) * 0.35,
          yaw: 0,
          color: seatColors[Math.floor(Math.random() * (x < 0 ? 3 : 6)) % seatColors.length],
        });
      }
    }

    // Near stand (+Z): subtle low 2-row bowl edge (never blocks broadcast camera!)
    if (t < 2) {
      const nearStep = new THREE.Mesh(new THREE.BoxGeometry(longLen, stepH * 0.72, stepD), concreteMat);
      nearStep.position.set(0, (t + 1) * stepH * 0.72 - (stepH * 0.72) / 2, zOffset);
      group.add(nearStep);
    }
  }

  // Far grandstand sleek cantilevered roof canopy
  const farRoof = new THREE.Mesh(new THREE.BoxGeometry(longLen + 4, 0.7, 10.5), roofMat);
  farRoof.position.set(0, tiers * stepH + 4.8, -(halfWidth + 8.6));
  farRoof.rotation.x = 0.08;
  group.add(farRoof);
  const farFascia = new THREE.Mesh(new THREE.BoxGeometry(longLen + 4, 0.45, 0.35), tierAccentMat);
  farFascia.position.set(0, tiers * stepH + 4.4, -(halfWidth + 3.4));
  group.add(farFascia);
  // Roof steel support columns
  const colGeo = new THREE.CylinderGeometry(0.24, 0.32, tiers * stepH + 4.8, 8);
  const colStep = isCompact ? 8 : 12;
  for (let x = -longLen / 2 + 4; x <= longLen / 2 - 4; x += colStep) {
    const col = new THREE.Mesh(colGeo, tierAccentMat);
    col.position.set(x, (tiers * stepH + 4.8) / 2, -(halfWidth + 13.0));
    group.add(col);
  }

  // Behind-goal stands (-X & +X)
  const endLen = halfWidth * 2 + 8.5;
  for (const xs of [-1, 1]) {
    for (let t = 0; t < 5; t++) {
      const xOff = halfLength + 5.2 + t * stepD;
      const h = (t + 1) * stepH;
      const endStep = new THREE.Mesh(new THREE.BoxGeometry(stepD + 0.05, stepH, endLen), concreteMat);
      endStep.position.set(xs * xOff, h - stepH / 2, 0);
      group.add(endStep);

      for (let z = -endLen / 2 + 2; z <= endLen / 2 - 2; z += 1.5) {
        if (Math.random() < 0.75) {
          crowdSlots.push({
            x: xs * xOff + (Math.random() - 0.5) * 0.35,
            y: h,
            z: z + (Math.random() - 0.5) * 0.4,
            yaw: xs > 0 ? -Math.PI / 2 : Math.PI / 2,
            color: xs < 0
              ? Math.random() < 0.65 ? seatColors[0] : seatColors[1]
              : Math.random() < 0.65 ? seatColors[2] : seatColors[1],
          });
        }
      }
    }
    const endWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.5, endLen + 1), tierAccentMat);
    endWall.position.set(xs * (halfLength + 12.6), 3.75, 0);
    group.add(endWall);
  }

  // InstancedMesh crowd spectators (torso+head composite silhouette with per-instance scale/tint variation!)
  const specGeo = new THREE.CapsuleGeometry(0.24, 0.46, 4, 6);
  specGeo.translate(0, 0.48, 0);
  const specMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.0,
  });
  const crowdMesh = new THREE.InstancedMesh(specGeo, specMat, crowdSlots.length);
  const dummy = new THREE.Object3D();
  const crowdBaseMatrices: THREE.Matrix4[] = [];
  const crowdPhases = new Float32Array(crowdSlots.length);

  crowdSlots.forEach((slot, i) => {
    const s = 0.86 + Math.random() * 0.28; // ±15% natural scale variation
    dummy.position.set(slot.x, slot.y, slot.z);
    dummy.rotation.set(0, slot.yaw, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);
    crowdMesh.setColorAt(i, slot.color);
    crowdBaseMatrices.push(dummy.matrix.clone());
    crowdPhases[i] = Math.random() * Math.PI * 2;
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  crowdMesh.frustumCulled = false;
  group.add(crowdMesh);

  // 4 Towering Floodlight Pylons
  const floodlightHeads = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: 0xfff2cf,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
  });
  const pylonPos: [number, number][] = [
    [-halfLength - 11, -halfWidth - 10],
    [halfLength + 11, -halfWidth - 10],
    [-halfLength - 11, halfWidth + 10],
    [halfLength + 11, halfWidth + 10],
  ];
  for (const [px, pz] of pylonPos) {
    group.add(buildFloodlightPylon(px, pz, floodlightHeads));
  }

  // Distant silhouette trees around outer stadium park for natural horizon depth
  const treeCount = 48;
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.48, 3.2, 6);
  trunkGeo.translate(0, 1.6, 0);
  const crownGeo = new THREE.ConeGeometry(2.6, 7.2, 7);
  crownGeo.translate(0, 6.2, 0);
  const trunks = new THREE.InstancedMesh(
    trunkGeo,
    new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.95 }),
    treeCount,
  );
  const crowns = new THREE.InstancedMesh(
    crownGeo,
    new THREE.MeshStandardMaterial({ color: 0x1e4028, roughness: 0.92 }),
    treeCount,
  );
  const baseTreeRad = isCompact ? 38 : 52;
  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2;
    const rad = baseTreeRad + (i % 5) * 6 + Math.random() * 5;
    const s = 0.85 + Math.random() * 0.4;
    dummy.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad * 0.82);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);
    crowns.setColorAt(i, new THREE.Color().setHSL(0.35 + (Math.random() - 0.5) * 0.04, 0.35, 0.2 + Math.random() * 0.08));
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks);
  group.add(crowns);

  return {
    group,
    floodlightHeads,
    adBoardTex,
    cornerFlags,
    crowdMesh,
    crowdBaseMatrices,
    crowdPhases,
    goalNets: [goalHome.netCtrl, goalAway.netCtrl],
    crowdCheer: 0,
  };
}

export function disposeStadium(stadium: StadiumRefs): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  stadium.group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
        if (std.bumpMap) textures.add(std.bumpMap);
        if (std.roughnessMap) textures.add(std.roughnessMap);
        if (std.emissiveMap) textures.add(std.emissiveMap);
      }
    }
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
  for (const t of textures) t.dispose();
}

export function buildBallRig(maxAniso: number, shadowTex: THREE.CanvasTexture): BallRig {
  const group = new THREE.Group();
  const { map, bumpMap } = createSoccerBallTextures(maxAniso);

  const geo = new THREE.SphereGeometry(BALL_RADIUS, 28, 24);
  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.015,
    roughness: 0.28,
    metalness: 0.05,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  group.add(mesh);

  // Ground contact shadow beneath ball (scales/fades with height!)
  const shadowGeo = new THREE.PlaneGeometry(BALL_RADIUS * 3.4, BALL_RADIUS * 3.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.025;

  // Crisp subtle landing target ring visible when ball is airborne
  const ringGeo = new THREE.RingGeometry(BALL_RADIUS * 0.95, BALL_RADIUS * 1.25, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const heightRingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const heightRing = new THREE.Mesh(ringGeo, heightRingMat);
  heightRing.position.y = 0.03;

  return { group, mesh, shadow, shadowMat, heightRing, heightRingMat };
}

export function buildPlayerRig(
  p: PlayerState,
  shadowTex: THREE.CanvasTexture,
  maxAniso: number,
): PlayerRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const isHome = p.team === 'home';
  const isKeeper = p.role === 'keeper';

  const jerseyBg = isKeeper
    ? isHome ? '#15803d' : '#a16207'
    : isHome ? '#dc2626' : '#2563eb';
  const jerseyStripe = isKeeper
    ? isHome ? '#4ade80' : '#facc15'
    : isHome ? '#991b1b' : '#1e3a8a';
  const shortColor = isKeeper ? 0x111827 : isHome ? 0xf8fafc : 0x0f172a;
  const sockColor = isKeeper ? 0x166534 : isHome ? 0xb91c1c : 0x1d4ed8;
  const bootColor = isHome ? 0xfbbf24 : 0x38bdf8;

  const jerseyTex = createJerseyNumberTexture(p.number, jerseyBg, jerseyStripe, '#ffffff', maxAniso);

  const jerseyMat = new THREE.MeshStandardMaterial({
    map: jerseyTex,
    roughness: 0.84,
    metalness: 0.0,
  });
  const solidJerseyMat = new THREE.MeshStandardMaterial({
    color: jerseyBg,
    roughness: 0.84,
    metalness: 0.0,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: shortColor,
    roughness: 0.78,
    metalness: 0.0,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: sockColor,
    roughness: 0.82,
    metalness: 0.0,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: bootColor,
    roughness: 0.32,
    metalness: 0.18,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: SKIN_TONES[p.skinTone % SKIN_TONES.length],
    roughness: 0.62,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: HAIR_COLORS[p.hairColor % HAIR_COLORS.length],
    roughness: 0.85,
    metalness: 0.0,
  });

  // 1. Primary torso (athletic tapered chest facing +X in local rig space!)
  const torsoGeo = new THREE.BoxGeometry(0.32, 0.56, 0.46);
  const torso = new THREE.Mesh(torsoGeo, [
    jerseyMat, // +X front
    jerseyMat, // -X back with number!
    solidJerseyMat,
    solidJerseyMat,
    solidJerseyMat,
    solidJerseyMat,
  ]);
  torso.position.y = 1.12;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // 2. Collar trim accent
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 12), shortsMat);
  collar.position.y = 1.43;
  bodyPivot.add(collar);

  // 3. Shorts / pelvis block
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.24, 0.42), shortsMat);
  pelvis.position.y = 0.76;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  // 4. Articulated Head + Hair Cap + Subtle brow visor orientation
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), headMat);
  head.position.set(0.02, 1.59, 0);
  head.castShadow = true;
  bodyPivot.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.172, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hair.position.set(-0.01, 1.61, 0);
  hair.rotation.z = 0.22;
  bodyPivot.add(hair);

  // 5. Articulated Legs (thigh + shin/sock + sculpted cleat boot facing +X)
  const makeLeg = (zSide: number) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.72, zSide * 0.125);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.34, 10), shortsMat);
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    leg.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.32, 10), sockMat);
    shin.position.y = -0.49;
    shin.castShadow = true;
    leg.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.115), bootMat);
    boot.position.set(0.065, -0.67, 0);
    boot.castShadow = true;
    leg.add(boot);

    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg);
  bodyPivot.add(rightLeg);

  // 6. Articulated Arms (sleeve + forearm + hand / keeper glove)
  const gloveMat = isKeeper
    ? new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.55 })
    : headMat;
  const makeArm = (zSide: number) => {
    const arm = new THREE.Group();
    arm.position.set(0, 1.33, zSide * 0.29);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.24, 8), solidJerseyMat);
    sleeve.position.y = -0.12;
    arm.add(sleeve);

    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.26, 8), headMat);
    fore.position.y = -0.35;
    arm.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(isKeeper ? 0.072 : 0.048, 8, 8), gloveMat);
    hand.position.y = -0.5;
    arm.add(hand);

    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm);
  bodyPivot.add(rightArm);

  // 7. Ground radial contact shadow
  const sGeo = new THREE.PlaneGeometry(1.4, 1.4);
  sGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    sGeo,
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  shadow.position.y = 0.02;
  group.add(shadow);

  // 8. Active human selection ring on turf
  const ringGeo = new THREE.RingGeometry(0.68, 0.84, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const selectRingMat = new THREE.MeshBasicMaterial({
    color: isHome ? 0xfbbf24 : 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const selectRing = new THREE.Mesh(ringGeo, selectRingMat);
  selectRing.position.y = 0.032;
  selectRing.visible = false;
  group.add(selectRing);

  // 9. Diegetic shot-charge arrow/arc directly on the turf
  const chargeArcPivot = new THREE.Group();
  chargeArcPivot.position.y = 0.04;
  const arcGeo = new THREE.PlaneGeometry(1.2, 0.28);
  arcGeo.rotateX(-Math.PI / 2);
  arcGeo.translate(0.95, 0, 0);
  const chargeArcMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const chargeArc = new THREE.Mesh(arcGeo, chargeArcMat);
  chargeArcPivot.add(chargeArc);
  group.add(chargeArcPivot);

  return {
    id: p.id,
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    shadow,
    selectRing,
    selectRingMat,
    chargeArc,
    chargeArcMat,
    chargeArcPivot,
    headMat,
  };
}
