/// <reference types="vite/client" />

declare module "mime-types" {
  export function contentType(str: string): string | false;
  const mime: {
    readonly contentType: typeof contentType;
  };
  export default mime;
}
