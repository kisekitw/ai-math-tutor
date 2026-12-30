import type {
  GuideRequest,
  ImportProblemRequest,
  ModelOption,
  ProblemAsset,
  SocraticGuidance,
} from "@/features/shared/domain";

export type TutorProvider = {
  importProblem: (request: ImportProblemRequest) => Promise<ProblemAsset>;
  guide: (request: GuideRequest) => Promise<SocraticGuidance>;
};

export type ProviderResolution =
  | { ok: true; provider: TutorProvider }
  | { ok: false; status: 503; error: string };

export type AvailableModels = {
  models: ModelOption[];
  defaultModelId: string;
};
