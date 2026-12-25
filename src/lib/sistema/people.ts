/**
 * 5.34.0 · Gestión → Equipo → Personas: cómo se reparte la lista (al mando, jugadores, sin acceso) y qué filtros salen.
 * Lógica pura, con pruebas en __tests__/people.test.ts.
 */
import type { Act } from "./role-guide.ts";
import type { Base, PermSet } from "./roles.ts";

export type PersonState = {
  /** Perfil del que parte el suyo: decide si está al mando o es jugador. */
  base: Base;
  active: boolean;
  /** Sigue con la contraseña provisional que se le dio. */
  provisional: boolean;
  /** Tiene permisos personalizados. */
  customized: boolean;
};

export type PeopleFilter = "todos" | "provisional" | "a-medida" | "sin-acceso";
const TESTS: Record<PeopleFilter, (p: PersonState) => boolean> = {
  todos: () => true,
  // A quien no puede entrar no hay que perseguirlo para que cambie la contraseña
  provisional: (p) => p.active && p.provisional,
  "a-medida": (p) => p.customized,
  "sin-acceso": (p) => !p.active,
};
const FILTER_LABEL: Record<PeopleFilter, string> = {
  todos: "Todos", provisional: "Provisional", "a-medida": "A medida", "sin-acceso": "Sin acceso",
};

export const inFilter = (p: PersonState, f: PeopleFilter) => TESTS[f](p);

/** Filtros que tienen a alguien dentro, con su cuenta. Si solo queda «Todos», no hace falta enseñar ninguno. */
export function peopleFilters(people: PersonState[]): { key: PeopleFilter; label: string; count: number }[] {
  const all = (Object.keys(TESTS) as PeopleFilter[]).map((key) => ({ key, label: FILTER_LABEL[key], count: people.filter(TESTS[key]).length }));
  const some = all.filter((f) => f.key === "todos" || f.count > 0);
  return some.length > 1 ? some : [];
}

/** El filtro de la URL, si existe y tiene a alguien; si no, todos. */
export const pickFilter = (value: string | undefined, people: PersonState[]): PeopleFilter =>
  peopleFilters(people).find((f) => f.key === value)?.key ?? "todos";

export type PeopleGroup<T> = { key: "mando" | "jugadores" | "sin-acceso"; title: string; people: T[] };

/** Al mando, jugadores y, al final, quien no puede entrar. Cada grupo conserva el orden que traía (por nº de ficha). */
export function groupPeople<T extends PersonState>(people: T[]): PeopleGroup<T>[] {
  const groups: PeopleGroup<T>[] = [
    { key: "mando", title: "Al mando", people: people.filter((p) => p.active && p.base !== "player") },
    { key: "jugadores", title: "Jugadores", people: people.filter((p) => p.active && p.base === "player") },
    { key: "sin-acceso", title: "Sin acceso", people: people.filter((p) => !p.active) },
  ];
  return groups.filter((g) => g.people.length);
}

/** Lo que puede hacer en un apartado, en dos palabras. */
export function accessLevel(perms: PermSet[string] | undefined): "Gestiona" | "Solo ve" | "No entra" {
  const manages: Act[] = ["create", "update", "delete"];
  if (manages.some((a) => perms?.[a])) return "Gestiona";
  return perms?.read ? "Solo ve" : "No entra";
}
