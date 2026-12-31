export type ProblemOutcome = "correct" | "incorrect" | "conceptStuck";

export type ImageMimeType = "image/png" | "image/jpeg" | "image/webp";

export type ProblemSourceKind = "homework" | "exam";

export type CropRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CropCorner = "nw" | "ne" | "sw" | "se";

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

export type SavedProblemSession = {
  id: string;
  sourceKind: ProblemSourceKind;
  problem: ProblemAsset;
  turns: TutorTurn[];
  outcome: ProblemOutcome | "in_progress";
  createdAt: string;
  updatedAt: string;
  elapsedSeconds?: number;
};

export type SessionFilter = "all" | ProblemSourceKind;

export type CropDraft = {
  imageDataUrl: string;
  mimeType: ImageMimeType;
  sourceKind: ProblemSourceKind;
  cropRect: CropRect;
};

export type WorkspaceState =
  | {
      view: "center";
      sessions: SavedProblemSession[];
      filter: SessionFilter;
      error?: string;
      storageWarning?: string;
    }
  | {
      view: "cropping";
      sessions: SavedProblemSession[];
      filter: SessionFilter;
      draft: CropDraft;
    }
  | {
      view: "importing";
      sessions: SavedProblemSession[];
      filter: SessionFilter;
      previewUrl: string;
      sourceKind: ProblemSourceKind;
    }
  | {
      view: "ready";
      sessions: SavedProblemSession[];
      filter: SessionFilter;
      activeSessionId: string;
      pending: boolean;
      error?: string;
    };

export type GradeLevel =
  | "G1"
  | "G2"
  | "G3"
  | "G4"
  | "G5"
  | "G6"
  | "J1"
  | "J2"
  | "J3"
  | "H1"
  | "H2"
  | "H3";

export type GuidanceMode = "standard" | "challenge";

export type TutorPersona =
  | "warmSenior"
  | "studyBuddy"
  | "funnyClassmate"
  | "cramSchoolPro";

export type ModelProvider = "gemini" | "openai" | "anthropic" | "mock";

export type ModelOption = {
  id: string;
  provider: ModelProvider;
  label: string;
};

export type TutorSettings = {
  grade: GradeLevel;
  guidanceMode: GuidanceMode;
  persona: TutorPersona;
  modelId?: string;
};

export type ImportProblemRequest = {
  imageDataUrl: string;
  mimeType: ImageMimeType;
  settings?: TutorSettings;
};

export type GuideRequest = {
  problem: ProblemAsset;
  turns: TutorTurn[];
  studentText: string;
  canvasSnapshotDataUrl?: string;
  canvasSnapshotDataUrls?: string[];
  typedAnswer?: string;
  workPhotoDataUrl?: string;
  settings?: TutorSettings;
};
