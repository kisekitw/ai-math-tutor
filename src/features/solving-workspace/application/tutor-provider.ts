import type {
  GuideRequest,
  ImportProblemRequest,
  ModelOption,
  ProblemAsset,
  SocraticGuidance,
} from "@/features/shared/domain";
import type {
  SplitProblem,
  SplitProblemsRequest,
} from "@/features/problem-import/server";

export type TutorProvider = {
  importProblem: (request: ImportProblemRequest) => Promise<ProblemAsset>;
  splitProblems: (request: SplitProblemsRequest) => Promise<SplitProblem[]>;
  guide: (request: GuideRequest) => Promise<SocraticGuidance>;
};

export type ProviderResolution =
  | { ok: true; provider: TutorProvider }
  | { ok: false; status: 503; error: string };

export type AvailableModels = {
  models: ModelOption[];
  defaultModelId: string;
};
