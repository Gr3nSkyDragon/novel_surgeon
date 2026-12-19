declare module "pagedjs" {
  export class Previewer {
    preview(content: HTMLElement, stylesheets: string[], renderTo?: HTMLElement): Promise<unknown>;
  }
}
