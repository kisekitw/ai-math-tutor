export type ProblemOutcome = "correct" | "incorrect" | "conceptStuck";

export type ImageMimeType = "image/png" | "image/jpeg" | "image/webp";

export type ProblemAsset = {
  imageDataUrl: string;
  mimeType: ImageMimeType;
  extractedText: string;
  topic: string;
};

export type SocraticGuidance = {
  observation: string;
  hintQuestion: string;
  nextMicroStep: string;
  isSolved: boolean;
  suggestedOutcome?: ProblemOutcome;
};

export type TutorTurn = {
  id: string;
  role: "student" | "tutor";
  text: string;
  canvasSnapshotDataUrl?: string;
  guidance?: SocraticGuidance;
  createdAt: string;
};

export type WorkspaceState =
  | { phase: "empty"; error?: string }
  | { phase: "importing"; previewUrl: string }
  | {
      phase: "ready";
      sessionId: string;
      problem: ProblemAsset;
      turns: TutorTurn[];
      outcome: ProblemOutcome | "in_progress";
      pending: boolean;
      error?: string;
    };

export type ImportProblemRequest = {
  imageDataUrl: string;
  mimeType: ImageMimeType;
};

export type GuideRequest = {
  problem: ProblemAsset;
  turns: TutorTurn[];
  studentText: string;
  canvasSnapshotDataUrl?: string;
};
