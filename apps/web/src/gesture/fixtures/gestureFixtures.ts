import type { NormalizedHandResult, Point3D } from "../protocol";

function makeBaseHand(options: {
  palmX?: number;
  palmY?: number;
  palmScale?: number;
  pinchGap?: number;
  indexExtended?: boolean;
  otherExtended?: boolean;
  handedness?: "Left" | "Right";
  handednessScore?: number;
  gestureName?: string;
  gestureScore?: number;
}): NormalizedHandResult {
  const {
    palmX = 0.5,
    palmY = 0.5,
    palmScale = 0.12,
    pinchGap = 0.08,
    indexExtended = true,
    otherExtended = false,
    handedness = "Right",
    handednessScore = 0.95,
    gestureName = "None",
    gestureScore = 0.9,
  } = options;

  const pts: Point3D[] = Array.from({ length: 21 }, () => ({ x: palmX, y: palmY + palmScale * 0.6, z: 0 }));
  const world: Point3D[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0.08, z: 0 }));

  // Wrist L0 & Middle MCP L9 define palm size s = |L0 - L9|
  pts[0] = { x: palmX, y: palmY + palmScale * 0.5, z: 0 };
  pts[9] = { x: palmX, y: palmY - palmScale * 0.5, z: 0 };
  world[0] = { x: 0, y: 0.05, z: 0 };
  world[9] = { x: 0, y: -0.05, z: 0 }; // |L0 - L9| = 0.10 m in world coords

  // Thumb tip L4 & Index tip L8 control pinch ratio |L4-L8|/0.10
  world[4] = { x: -pinchGap / 2, y: -0.08, z: 0 };
  world[8] = { x: pinchGap / 2, y: -0.08, z: 0 };

  pts[4] = { x: palmX - palmScale * 0.3, y: palmY - palmScale * 0.2, z: 0 };
  // Index L5, L6, L7, L8
  pts[5] = { x: palmX - palmScale * 0.2, y: palmY - palmScale * 0.3, z: 0 };
  pts[6] = { x: palmX - palmScale * 0.2, y: palmY - palmScale * 0.6, z: 0 };
  pts[7] = { x: palmX - palmScale * 0.2, y: palmY - palmScale * (indexExtended ? 0.9 : 0.45), z: 0 };
  pts[8] = { x: palmX - palmScale * 0.2, y: palmY - palmScale * (indexExtended ? 1.15 : 0.3), z: 0 };

  // Middle, ring, pinky
  const mcps: Array<[number, number]> = [
    [10, 0],
    [14, 0.2],
    [18, 0.4],
  ];
  for (const [pip, ox] of mcps) {
    const px = palmX + palmScale * ox;
    pts[pip - 1] = { x: px, y: palmY - palmScale * 0.25, z: 0 };
    pts[pip] = { x: px, y: palmY - palmScale * 0.5, z: 0 };
    pts[pip + 1] = { x: px, y: palmY - palmScale * (otherExtended ? 0.85 : 0.35), z: 0 };
    pts[pip + 2] = { x: px, y: palmY - palmScale * (otherExtended ? 1.1 : 0.2), z: 0 };
  }

  return {
    landmarks: pts,
    worldLandmarks: world,
    handedness,
    handednessScore,
    gestureName,
    gestureScore,
  };
}

export const GESTURE_FIXTURES = {
  point: (palmX = 0.5, palmY = 0.5) =>
    makeBaseHand({ palmX, palmY, pinchGap: 0.08, indexExtended: true, otherExtended: false, gestureName: "Pointing_Up", gestureScore: 0.92 }),
  pinchNear: (palmX = 0.5, palmY = 0.5) =>
    makeBaseHand({ palmX, palmY, palmScale: 0.22, pinchGap: 0.015, indexExtended: true, otherExtended: false }),
  pinchFar: (palmX = 0.5, palmY = 0.5) =>
    makeBaseHand({ palmX, palmY, palmScale: 0.07, pinchGap: 0.015, indexExtended: true, otherExtended: false }),
  pinchRelease: (palmX = 0.5, palmY = 0.5) =>
    makeBaseHand({ palmX, palmY, pinchGap: 0.055, indexExtended: true, otherExtended: false }),
  openPalm: (palmX = 0.5, palmY = 0.5, score = 0.88) =>
    makeBaseHand({ palmX, palmY, pinchGap: 0.09, indexExtended: true, otherExtended: true, gestureName: "Open_Palm", gestureScore: score }),
  closedFist: (score = 0.86) =>
    makeBaseHand({ pinchGap: 0.07, indexExtended: false, otherExtended: false, gestureName: "Closed_Fist", gestureScore: score }),
  thumbUp: (score = 0.91) =>
    makeBaseHand({ pinchGap: 0.09, indexExtended: false, otherExtended: false, gestureName: "Thumb_Up", gestureScore: score }),
  thumbDown: (score = 0.91) =>
    makeBaseHand({ pinchGap: 0.09, indexExtended: false, otherExtended: false, gestureName: "Thumb_Down", gestureScore: score }),
  restingOutsideZone: () =>
    makeBaseHand({ palmX: 0.04, palmY: 0.96, pinchGap: 0.01, indexExtended: false, otherExtended: false }),
  twoHandPinch: (spreadX: number) => [
    makeBaseHand({ palmX: 0.5 - spreadX / 2, palmY: 0.5, pinchGap: 0.015, handedness: "Left" }),
    makeBaseHand({ palmX: 0.5 + spreadX / 2, palmY: 0.5, pinchGap: 0.015, handedness: "Right" }),
  ],
};
