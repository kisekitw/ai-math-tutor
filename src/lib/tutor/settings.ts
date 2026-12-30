import type {
  GradeLevel,
  GuidanceMode,
  TutorPersona,
  TutorSettings,
} from "./types";

export const SETTINGS_STORAGE_KEY = "ai-math-tutor:settings:v1";

export const DEFAULT_TUTOR_SETTINGS: TutorSettings = {
  grade: "G6",
  guidanceMode: "standard",
  persona: "warmSenior",
};

export const GRADE_LEVELS: readonly GradeLevel[] = [
  "G1",
  "G2",
  "G3",
  "G4",
  "G5",
  "G6",
  "J1",
  "J2",
  "J3",
  "H1",
  "H2",
  "H3",
];

export const GRADE_GROUPS: ReadonlyArray<{
  label: string;
  grades: ReadonlyArray<{ id: GradeLevel; label: string }>;
}> = [
  {
    label: "國小",
    grades: [
      { id: "G1", label: "國小一年級" },
      { id: "G2", label: "國小二年級" },
      { id: "G3", label: "國小三年級" },
      { id: "G4", label: "國小四年級" },
      { id: "G5", label: "國小五年級" },
      { id: "G6", label: "國小六年級" },
    ],
  },
  {
    label: "國中",
    grades: [
      { id: "J1", label: "國中一年級" },
      { id: "J2", label: "國中二年級" },
      { id: "J3", label: "國中三年級" },
    ],
  },
  {
    label: "高中",
    grades: [
      { id: "H1", label: "高中一年級" },
      { id: "H2", label: "高中二年級" },
      { id: "H3", label: "高中三年級" },
    ],
  },
];

export const GUIDANCE_MODES: ReadonlyArray<{
  id: GuidanceMode;
  label: string;
  description: string;
}> = [
  {
    id: "standard",
    label: "標準模式",
    description: "一步一步給比較清楚的小提示。",
  },
  {
    id: "challenge",
    label: "挑戰模式",
    description: "只給方向和反思問題，讓你自己想下一步。",
  },
];

export const TUTOR_PERSONAS: ReadonlyArray<{
  id: TutorPersona;
  label: string;
  description: string;
}> = [
  {
    id: "warmSenior",
    label: "暖心學長姐",
    description: "溫和陪你拆題，語氣像坐在旁邊的學長姐。",
  },
  {
    id: "studyBuddy",
    label: "讀書會夥伴",
    description: "像同學一起討論，用「我們」一起想。",
  },
  {
    id: "funnyClassmate",
    label: "開心果同學",
    description: "語氣輕鬆，偶爾開個小玩笑，但不離題。",
  },
  {
    id: "cramSchoolPro",
    label: "補習班名師",
    description: "講重點、抓步驟，像補習班老師盯進度。",
  },
];

const GRADE_SET = new Set<string>(GRADE_LEVELS);
const GUIDANCE_SET = new Set<string>(["standard", "challenge"]);
const PERSONA_SET = new Set<string>([
  "warmSenior",
  "studyBuddy",
  "funnyClassmate",
  "cramSchoolPro",
]);

export function isGradeLevel(value: unknown): value is GradeLevel {
  return typeof value === "string" && GRADE_SET.has(value);
}

export function isGuidanceMode(value: unknown): value is GuidanceMode {
  return typeof value === "string" && GUIDANCE_SET.has(value);
}

export function isTutorPersona(value: unknown): value is TutorPersona {
  return typeof value === "string" && PERSONA_SET.has(value);
}

export function gradeLabel(grade: GradeLevel): string {
  for (const group of GRADE_GROUPS) {
    const match = group.grades.find((item) => item.id === grade);
    if (match) {
      return match.label;
    }
  }
  return grade;
}

export function personaLabel(persona: TutorPersona): string {
  return TUTOR_PERSONAS.find((item) => item.id === persona)?.label ?? persona;
}

export function getPersonaOpeningGreeting(
  persona: TutorPersona,
  topic: string,
): string {
  const safeTopic = topic.trim() || "這題";
  switch (persona) {
    case "warmSenior":
      return `我是暖心學長姐。我們一起看這題「${safeTopic}」。你先從看得懂的地方開始寫。`;
    case "studyBuddy":
      return `我是讀書會夥伴。這題「${safeTopic}」我們一起拆。你先寫你看到的條件。`;
    case "funnyClassmate":
      return `我是開心果同學。這題「${safeTopic}」來了。我們慢慢拆，先不要急著交卷。`;
    case "cramSchoolPro":
      return `我是補習班名師。這題「${safeTopic}」先抓已知條件。寫完再送給我看。`;
    default: {
      const exhaustive: never = persona;
      return exhaustive;
    }
  }
}

export function parseTutorSettings(raw: unknown): TutorSettings {
  if (!isRecord(raw)) {
    return { ...DEFAULT_TUTOR_SETTINGS };
  }
  if (
    !isGradeLevel(raw.grade) ||
    !isGuidanceMode(raw.guidanceMode) ||
    !isTutorPersona(raw.persona)
  ) {
    return { ...DEFAULT_TUTOR_SETTINGS };
  }

  const settings: TutorSettings = {
    grade: raw.grade,
    guidanceMode: raw.guidanceMode,
    persona: raw.persona,
  };

  if (typeof raw.modelId === "string") {
    const modelId = raw.modelId.trim();
    if (modelId.length > 0) {
      settings.modelId = modelId;
    }
  } else if (raw.modelId !== undefined) {
    return { ...DEFAULT_TUTOR_SETTINGS };
  }

  return settings;
}

export function parseTutorSettingsStrict(
  raw: unknown,
): { ok: true; value: TutorSettings } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: { ...DEFAULT_TUTOR_SETTINGS } };
  }
  if (!isRecord(raw)) {
    return { ok: false, error: "AI 設定格式不正確。" };
  }
  if (
    !isGradeLevel(raw.grade) ||
    !isGuidanceMode(raw.guidanceMode) ||
    !isTutorPersona(raw.persona)
  ) {
    return { ok: false, error: "AI 設定格式不正確。" };
  }
  if (raw.modelId !== undefined && typeof raw.modelId !== "string") {
    return { ok: false, error: "AI 設定格式不正確。" };
  }

  const settings: TutorSettings = {
    grade: raw.grade,
    guidanceMode: raw.guidanceMode,
    persona: raw.persona,
  };
  if (typeof raw.modelId === "string") {
    const modelId = raw.modelId.trim();
    if (modelId.length > 0) {
      settings.modelId = modelId;
    }
  }
  return { ok: true, value: settings };
}

let cachedRaw: string | null | undefined;
let cachedSettings: TutorSettings = { ...DEFAULT_TUTOR_SETTINGS };
const settingsListeners = new Set<() => void>();

export function loadTutorSettings(): TutorSettings {
  if (typeof window === "undefined") {
    return { ...DEFAULT_TUTOR_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw === null || raw.length === 0) {
      return { ...DEFAULT_TUTOR_SETTINGS };
    }
    return parseTutorSettings(JSON.parse(raw) as unknown);
  } catch {
    return { ...DEFAULT_TUTOR_SETTINGS };
  }
}

export function getTutorSettingsSnapshot(): TutorSettings {
  if (typeof window === "undefined") {
    return cachedSettings;
  }
  const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
  if (raw === cachedRaw) {
    return cachedSettings;
  }
  cachedRaw = raw;
  cachedSettings = loadTutorSettings();
  return cachedSettings;
}

export function getTutorSettingsServerSnapshot(): TutorSettings {
  return DEFAULT_TUTOR_SETTINGS;
}

export function subscribeTutorSettings(listener: () => void): () => void {
  settingsListeners.add(listener);
  return () => {
    settingsListeners.delete(listener);
  };
}

export function saveTutorSettings(settings: TutorSettings): void {
  const next = parseTutorSettings(settings);
  cachedSettings = next;
  if (typeof window === "undefined") {
    return;
  }
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, raw);
    cachedRaw = raw;
  } catch {
    cachedRaw = undefined;
  }
  for (const listener of settingsListeners) {
    listener();
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
