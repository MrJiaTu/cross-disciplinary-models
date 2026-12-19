export interface ModelFields {
  readonly id: string;
  readonly name: string;
  readonly discipline: string;
  readonly description: string;
  readonly applicable_scenarios: readonly string[];
  readonly questions: readonly string[];
  readonly limitations: readonly string[];
  readonly related_models: readonly string[];
}

export interface Extension {
  readonly $schema: string;
  readonly schema_version: string;
  readonly namespace: string;
  readonly models: readonly ModelFields[];
}

export interface Model extends ModelFields {
  readonly source: { readonly file: string; readonly line: number; readonly label: string }
    | { readonly extension: string };
}

export interface Recommendation {
  topics: string[];
  models: Array<{ model: Model; reasons: string[] }>;
}

export interface RelatedModel {
  model: Model;
  depth: number;
  path: string[];
}

export interface Report {
  problems: string[];
  title: string;
  base: string | undefined;
  verdict: string | undefined;
  checkpoints: Array<{ due: string; text: string }>;
}

export interface Library {
  readonly version: string;
  readonly models: readonly Model[];
  get(id: string): Model | undefined;
  /** limit defaults to 10 and must be an integer between 1 and 50. */
  search(query: string, limit?: number): Model[];
  route(question: string): Recommendation;
  /** One shortest directed path per target. Depth defaults to 1 and is capped at 3. */
  related(id: string, depth?: number): RelatedModel[];
  checkReport(markdown: string): Report;
}

export function createLibrary(options?: { extensions?: readonly Extension[] }): Library;
