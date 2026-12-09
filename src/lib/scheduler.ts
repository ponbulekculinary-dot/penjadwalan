// Typed boundary around the unchanged, regression-tested original scheduling kernel.
import * as engine from "../../scheduler.js";
import {
  swapAssignments as swap,
  rotateAssignments as rotate,
} from "../../schedule-view.js";
export interface Slot {
  date: string;
  location: string;
  service: string;
  start: number;
  end: number;
  role: string;
  member: string | null;
  amount: number;
}
export interface Availability {
  member: string;
  kind: string;
  day?: string;
  month?: string;
  location?: string;
  services_json?: string;
}
export const sundays = engine.sundays as (month: string) => string[];
export const generate = engine.generate;
export const summary = engine.summary;
export const swapAssignments = (
  slots: Slot[],
  a: number,
  b: number,
  availability: Availability[] = [],
) => swap(slots, a, b, availability) as Slot[];
export const rotateAssignments = (
  slots: Slot[],
  indices: number[],
  availability: Availability[] = [],
) => rotate(slots, indices, availability) as Slot[];
export const SERVICE_RULES = engine.SERVICE_RULES as Array<{
  location: string;
  service: string;
  start: number;
  end: number;
  roles: string[];
}>;

export { assignmentFeedback, planAssignments } from "../../assignment-plan.js";
export const MEMBER_ROLES = engine.MEMBER_ROLES as Record<string, string[]>;
