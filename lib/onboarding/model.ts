export const setupSteps = ["profile", "catalogue", "team", "demo", "finish"] as const;
export type SetupStep = typeof setupSteps[number];
export type OptionalSetupStep = Exclude<SetupStep, "profile" | "finish">;
export type StepState = "not_started" | "in_progress" | "completed" | "skipped";

export type Onboarding = {
  status: Exclude<StepState, "skipped">;
  current: SetupStep;
  revision: number;
  startingSpace?: import("@/lib/kitchen-rendering/space").Space["type"];
  steps: Record<SetupStep, { status: StepState; updatedAt?: string }>;
};

export function newOnboarding(): Onboarding {
  return {
    status: "not_started",
    current: "profile",
    revision: 0,
    steps: {
      profile: { status: "not_started" },
      catalogue: { status: "not_started" },
      team: { status: "not_started" },
      demo: { status: "not_started" },
      finish: { status: "not_started" },
    },
  };
}

export function setupTransition(state: Onboarding, step: SetupStep, status: StepState, now: string): Onboarding {
  const steps = { ...state.steps, [step]: { status, updatedAt: now } };
  const current = status === "in_progress" ? step :
    setupSteps.find((key) => steps[key].status === "not_started" || steps[key].status === "in_progress") ?? "finish";
  return {
    ...state,
    status: step === "finish" ? "completed" : "in_progress",
    current,
    revision: state.revision + 1,
    steps,
  };
}

export type SetupFacts = { activeProducts: number; invitationsSent: number };
