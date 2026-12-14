/** Una marcación suelta (de cualquiera de las dos fuentes). Fecha `YYYY-MM-DD`, hora en minutos desde las 00:00. */
export interface RawPunch {
  /** Nombre tal como viene en el archivo. */
  name: string;
  /** Código del Jotform (ej. "EAC09"), si lo hay. */
  code?: string;
  date: string;
  minutes: number;
  /** Lo que dice el archivo; no se confía en él (a veces marcan "entrada" al salir). */
  kind: "in" | "out" | "unknown";
  source: "reloj" | "jotform" | "app";
  /** Ubicación (enlace de Google Maps): la que detectó el Jotform, o la de la app (siempre). */
  location?: string;
  /** Selfie de la ponchada desde la app (bucket punch-photos). */
  photoPath?: string;
  /** Empleado ya amarrado (la app, y las de Jotform viejas): no se busca por nombre. */
  employeeId?: string;
}

export interface Schedule {
  /** Lunes a viernes: entrada y salida, en minutos. */
  weekdayStart: number;
  weekdayEnd: number;
  /** Sábado. */
  saturdayStart: number;
  saturdayEnd: number;
  /** Si no hay marcación de salida se asume la hora normal de salida. */
  assumeMissingOut: boolean;
}

export const DEFAULT_SCHEDULE: Schedule = {
  weekdayStart: 7 * 60 + 30,
  weekdayEnd: 17 * 60,
  saturdayStart: 8 * 60,
  saturdayEnd: 13 * 60 + 30,
  assumeMissingOut: true,
};

export type DayFlag =
  /** No hay ninguna marcación en un día laborable. */
  | "absent"
  /** Falta la salida: se asumió la hora normal de salida. */
  | "missing_out"
  /** Falta la entrada (solo hay una marcación de tarde): se asumió a tiempo. */
  | "missing_in"
  /** Una sola marcación al mediodía o dos iguales: no se puede saber qué pasó. */
  | "unclear"
  /** Salió antes de la hora normal. */
  | "early_leave"
  /** Marcó en domingo. */
  | "sunday_punch"
  /** Marcó en un feriado (confirmado): el admin revisa cómo se paga. */
  | "holiday_punch"
  /** Sin marcaciones, pero el archivo del reloj todavía no llega a ese día: no es falta (todavía no se sabe). */
  | "no_clock_data";

/** Lo que falta saber de un día: hasta que alguien lo revise, la persona no pasa a la Quincena. */
export const BLOCKING_FLAGS: readonly DayFlag[] = ["missing_in", "missing_out", "unclear"];

/**
 * Revisión de un día hecha a mano en Pagos → Asistencia: la hora real de
 * entrada y/o salida (lo que dice la persona, la jefa de taller…). Manda
 * sobre las marcaciones de ese día y quita las dudas (y la falta, si se
 * anota que sí vino).
 */
export interface DayResolution {
  arrival: number | null;
  departure: number | null;
  note: string | null;
}

export interface DayResult {
  date: string;
  /** 1 = lunes … 6 = sábado, 0 = domingo. */
  weekday: number;
  arrival: number | null;
  departure: number | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  flags: DayFlag[];
  sources: ("reloj" | "jotform" | "app")[];
  /** El día se revisó a mano (ver `DayResolution`). */
  resolution?: DayResolution;
  /** Feriado (confirmado en Settings → Feriados): su nombre. */
  holiday?: string;
}

export interface EmployeeAttendance {
  days: DayResult[];
  lateMinutes: number;
  absentWeekdays: number;
  absentSaturdays: number;
  earlyLeaveMinutes: number;
  review: { date: string; flags: DayFlag[] }[];
  /** Días con algo por saber (`BLOCKING_FLAGS`) sin revisar todavía. */
  blockingDays: number;
}
