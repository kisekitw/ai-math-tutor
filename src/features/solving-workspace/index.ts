export { TutorWorkspace } from "./ui/TutorWorkspace";
export {
  HandwritingCanvas,
  type CanvasStroke,
  type HandwritingCanvasHandle,
} from "./ui/HandwritingCanvas";
export {
  IMPORT_SYSTEM_PROMPT,
  SOCRATIC_SYSTEM_PROMPT,
  WORKED_SOLUTION_SYSTEM_PROMPT,
  buildGuideSystemPrompt,
  buildGuideUserPrompt,
  buildImportUserPrompt,
  formatTutorTurnText,
  isOffTopicStudentText,
  problemSummary,
  studentGaveUp,
} from "./domain/prompts";
export {
  activeSession,
  initialWorkspaceState,
  workspaceReducer,
} from "./domain/reducer";
export type { WorkspaceAction } from "./domain/reducer";
export {
  GUIDE_TEXT_REQUIRED_MESSAGE,
  MODELS_RESPONSE_MESSAGE,
  listGuideCanvasSnapshots,
  parseAvailableModelsResponse,
  parseGuideRequest,
} from "./domain/schema";
export {
  MAX_SCRATCHPAD_PAGES,
  SCRATCHPAD_PAGE_LIMIT_MESSAGE,
  activeScratchpadPage,
  addScratchpadPage,
  canAddScratchpadPage,
  createScratchpad,
  selectNonBlankSnapshots,
  switchScratchpadPage,
  updateScratchpadPage,
} from "./domain/scratchpad";
export type { ScratchpadPage, ScratchpadState } from "./domain/scratchpad";
export {
  clampElapsedSeconds,
  formatElapsedSeconds,
  incrementElapsedSeconds,
  parseElapsedSeconds,
} from "./domain/timer";
