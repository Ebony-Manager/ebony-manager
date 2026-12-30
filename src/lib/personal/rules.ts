/**
 * El reglamento que la persona lee y firma al registrarse (/registro): un tema por pantalla, frases cortas.
 * Sale de «Reglas y Políticas» y «Política de horarios, asistencia, proyectos e InDrive» (los PDF de JotForm), con la
 * entrada del sábado a las 8:00 (Carlos, 30 dic). El contratista no lleva horario, ponchada, horas extra ni uniforme.
 *
 * Al cambiar una regla: subir RULES_VERSION y su fecha. Lo firmado antes guarda su propio texto en el PDF.
 */
export const RULES_VERSION = { number: 1, date: "2026-12-30" };

export type WorkKind = "employee" | "contractor";
type Text = { es: string; en: string };

export interface RuleTopic {
  key: "schedule" | "punch" | "overtime" | "projects" | "safety" | "conduct" | "tools" | "care";
  title: Text;
  points: Text[];
  /** Una pregunta corta para confirmar que se entendió. La correcta es `answer`. */
  question?: { ask: Text; options: Text[]; answer: number };
}

const SCHEDULE: RuleTopic = {
  key: "schedule",
  title: { es: "Tu horario en el taller", en: "Your workshop hours" },
  points: [
    { es: "Lunes a viernes: 7:30 a.m. a 5:00 p.m.", en: "Monday to Friday: 7:30 a.m. to 5:00 p.m." },
    { es: "Sábado: 8:00 a.m. a 1:30 p.m.", en: "Saturday: 8:00 a.m. to 1:30 p.m." },
    { es: "Si vas a faltar o llegar tarde, avísale antes a tu supervisor.", en: "If you'll be absent or late, tell your supervisor beforehand." },
  ],
  question: {
    ask: { es: "¿A qué hora entras el sábado?", en: "What time do you start on Saturday?" },
    options: [
      { es: "7:30 a.m.", en: "7:30 a.m." },
      { es: "8:00 a.m.", en: "8:00 a.m." },
      { es: "9:00 a.m.", en: "9:00 a.m." },
    ],
    answer: 1,
  },
};

const PUNCH: RuleTopic = {
  key: "punch",
  title: { es: "Poncha entrada y salida", en: "Punch in and out" },
  points: [
    { es: "Entrada: poncha cuando ya te cambiaste y estás listo para trabajar.", en: "In: punch once you've changed and are ready to work." },
    { es: "Salida: poncha antes de cambiarte de ropa.", en: "Out: punch before you change clothes." },
    { es: "En el taller, con el reloj. En un proyecto, con tu celular al llegar.", en: "At the workshop, on the clock. At a project, on your phone when you arrive." },
  ],
  question: {
    ask: { es: "¿Cuándo ponchas la salida?", en: "When do you punch out?" },
    options: [
      { es: "Antes de cambiarme de ropa", en: "Before changing clothes" },
      { es: "Después de cambiarme de ropa", en: "After changing clothes" },
    ],
    answer: 0,
  },
};

const OVERTIME: RuleTopic = {
  key: "overtime",
  title: { es: "Horas extra: con permiso antes", en: "Overtime: approval first" },
  points: [
    { es: "Para trabajar fuera del horario necesitas autorización antes.", en: "You need approval before working outside your hours." },
    { es: "Sin autorización, esas horas no se pagan como extra.", en: "Without approval, those hours aren't paid as overtime." },
  ],
};

const PROJECTS: RuleTopic = {
  key: "projects",
  title: { es: "Proyectos y transporte", en: "Projects and transport" },
  points: [
    { es: "Si el proyecto sigue mañana, vete directo a tu casa al terminar.", en: "If the project continues tomorrow, go straight home when you finish." },
    { es: "Volver al taller necesita autorización. Sin ella, ese tiempo y ese transporte no se pagan.", en: "Going back to the workshop needs approval. Without it, that time and ride aren't paid." },
    { es: "InDrive: solo si te lo autorizan antes.", en: "InDrive: only if approved beforehand." },
    { es: "Si hay transporte coordinado, todos van en ese. Si lo pierdes por llegar tarde, pagas el tuyo.", en: "If a ride is arranged, everyone takes it. If you miss it by being late, you pay for yours." },
  ],
};

const SAFETY: RuleTopic = {
  key: "safety",
  title: { es: "Nunca calles un incidente", en: "Never stay quiet about an incident" },
  points: [
    { es: "Avisa de inmediato si hay un accidente, un peligro o algo se daña.", en: "Report any accident, hazard or damage right away." },
    { es: "Vale para el taller y para la casa del cliente.", en: "It applies at the workshop and at the client's place." },
    { es: "En instalaciones, manda tu avance al grupo de WhatsApp a las 12:00 y a las 4:00.", en: "On installations, send your progress to the WhatsApp group at 12:00 and 4:00." },
  ],
  question: {
    ask: { es: "Se raya una puerta donde el cliente. ¿Qué haces?", en: "A door gets scratched at the client's. What do you do?" },
    options: [
      { es: "La arreglo y no digo nada", en: "Fix it and say nothing" },
      { es: "Aviso de inmediato", en: "Report it right away" },
      { es: "Espero a que alguien lo note", en: "Wait until someone notices" },
    ],
    answer: 1,
  },
};

const conduct = (kind: WorkKind): RuleTopic => ({
  key: "conduct",
  title: { es: "Respeto y presentación", en: "Respect and appearance" },
  points: [
    { es: "Trata con respeto a compañeros, superiores y clientes. No se permite el acoso ni la discriminación.", en: "Treat coworkers, managers and clients with respect. Harassment and discrimination aren't allowed." },
    { es: "Nada de alcohol, drogas ni tabaco, ni en el taller ni donde el cliente.", en: "No alcohol, drugs or tobacco, at the workshop or at the client's." },
    ...(kind === "employee" ? [{ es: "Usa siempre la camiseta de la empresa en el trabajo.", en: "Always wear the company shirt at work." }] : []),
    { es: "Trabaja sin joyas ni piercings.", en: "Work without jewelry or piercings." },
  ],
});

const TOOLS: RuleTopic = {
  key: "tools",
  title: { es: "Herramientas", en: "Tools" },
  points: [
    { es: "Ten tu caja completa. Si algo se daña o se acaba, pide el reemplazo.", en: "Keep your toolbox complete. If something breaks or runs out, ask for a replacement." },
    { es: "Si te prestan una herramienta, firma al recibirla y al devolverla.", en: "If you borrow a tool, sign when you get it and when you return it." },
    { es: "Úsalas con cuidado y avisa de inmediato si algo falla.", en: "Use them carefully and report any fault right away." },
  ],
};

const care = (kind: WorkKind): RuleTopic => ({
  key: "care",
  title: { es: "Cuida lo de todos", en: "Look after what we share" },
  points: [
    { es: "Usa bien los materiales y recursos de la empresa.", en: "Use company materials and resources well." },
    { es: "No compartas información de la empresa ni de los clientes.", en: "Don't share company or client information." },
    kind === "employee"
      ? { es: "Un daño por negligencia o a propósito se te puede descontar del salario.", en: "Damage from negligence or on purpose may be deducted from your salary." }
      : { es: "Un daño por negligencia o a propósito se te puede descontar del pago.", en: "Damage from negligence or on purpose may be deducted from your payment." },
    kind === "employee"
      ? { es: "No cumplir las reglas puede traer advertencias, descuentos o el fin del empleo, según la gravedad.", en: "Breaking the rules may lead to warnings, deductions or termination, depending on severity." }
      : { es: "No cumplir las reglas puede traer advertencias, descuentos o el fin del acuerdo, según la gravedad.", en: "Breaking the rules may lead to warnings, deductions or the end of the agreement, depending on severity." },
  ],
});

/** Los temas que le tocan a cada quien, en el orden en que los lee. */
export function rulesFor(kind: WorkKind): RuleTopic[] {
  return kind === "employee"
    ? [SCHEDULE, PUNCH, OVERTIME, PROJECTS, SAFETY, conduct(kind), TOOLS, care(kind)]
    : [SAFETY, conduct(kind), TOOLS, care(kind)];
}
