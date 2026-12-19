declare module "pagedjs" {
  export type PagedFlow = { total?: number; pages?: unknown[] };

  export class Previewer {
    constructor(options?: Record<string, unknown>);
    /** Stylesheets are URLs, or objects mapping a URL (used for resolving) to CSS text. */
    preview(content: Node | string, stylesheets: Array<string | Record<string, string>>, renderTo: HTMLElement): Promise<PagedFlow>;
    polisher: { destroy(): void };
    chunker?: { pages: Array<{ removeListeners(): void }> };
  }
}
