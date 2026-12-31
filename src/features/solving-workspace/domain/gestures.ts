import { PALM_CONTACT_PX } from "./viewport";

export type PointerKind = "mouse" | "pen" | "touch" | "palm";

export type PointerAction = "draw" | "pan" | "pinch" | "ignore";

export type GestureContext = {
  stylusPresent: boolean;
  handTool: boolean;
  activeTouchCount: number;
};

export type GestureMode = "idle" | "draw" | "pan" | "pinch";

export type GestureState =
  | { mode: "idle" }
  | { mode: "draw"; pointerId: number }
  | { mode: "pan"; pointerId: number; lastX: number; lastY: number }
  | {
      mode: "pinch";
      pointerIds: [number, number];
      lastMidX: number;
      lastMidY: number;
      lastDistance: number;
    };

export const idleGesture: GestureState = { mode: "idle" };

const POINTER_ROUTE: Record<
  PointerKind,
  (context: GestureContext) => PointerAction
> = {
  mouse: () => "draw",
  pen: () => "draw",
  palm: () => "ignore",
  touch: (context) => {
    if (context.activeTouchCount >= 2) {
      return "pinch";
    }
    if (context.stylusPresent || context.handTool) {
      return "pan";
    }
    return "draw";
  },
};

export function classifyPointer(
  pointerType: string,
  width: number,
  height: number,
): PointerKind {
  if (pointerType === "pen") {
    return "pen";
  }
  if (pointerType === "mouse") {
    return "mouse";
  }
  if (width >= PALM_CONTACT_PX || height >= PALM_CONTACT_PX) {
    return "palm";
  }
  return "touch";
}

export function routePointer(
  kind: PointerKind,
  context: GestureContext,
): PointerAction {
  return POINTER_ROUTE[kind](context);
}

export function wheelIntent(ctrlKey: boolean, metaKey: boolean): "zoom" | "pan" {
  return ctrlKey || metaKey ? "zoom" : "pan";
}
