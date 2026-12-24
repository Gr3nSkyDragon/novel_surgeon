/** What the installed app offers for reaching the phone (electron/link.cjs). A browser cannot listen, so there it is missing. */
export type PhoneLink = {
  listen: (port: number, hello: Uint8Array) => Promise<{ port: number; hosts: string[]; name?: string } | { problem: string }>;
  answer: (data: Uint8Array, hello: Uint8Array) => Promise<void>;
  stop: () => Promise<void>;
  /** Hears every message until the returned function is called. */
  onMessage: (hear: (message: Uint8Array) => void) => () => void;
  /** Hears when a phone hangs up before it was answered. */
  onGone: (hear: () => void) => () => void;
};

export const phoneLink = (): PhoneLink | undefined => (window as unknown as { novelSurgeonDesk?: { phone?: PhoneLink } }).novelSurgeonDesk?.phone;
