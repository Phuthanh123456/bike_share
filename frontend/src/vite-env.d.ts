/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL_1?: string;
  readonly VITE_API_URL_2?: string;
  readonly VITE_API_URL_3?: string;
  readonly VITE_USE_MOCK?: string;
  readonly VITE_DEFAULT_SITE?: string;
  readonly VITE_DEFAULT_SQL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
