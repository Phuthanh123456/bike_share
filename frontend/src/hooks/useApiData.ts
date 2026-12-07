import { useCallback, useEffect, useState } from "react";
import { toAppError, type ApiClient } from "@/lib/api";
import type {
  AppError,
  FragmentInfo,
  SchemaTable,
  SiteInfo,
} from "@/lib/types";

export interface SiteStatusState {
  sites: SiteInfo[];
  loading: boolean;
  error: AppError | null;
  refresh: () => void;
}

/** Loads `/sites` for the coordinator status bar. */
export function useSiteStatus(client: ApiClient): SiteStatusState {
  const [sites, setSites] = useState<SiteInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    client
      .getSites()
      .then((response) => {
        if (!cancelled) setSites(response.sites);
      })
      .catch((cause) => {
        if (!cancelled) setError(toAppError(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [client, reloadKey]);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  return { sites, loading, error, refresh };
}

export interface MetadataState {
  schema: SchemaTable[];
  fragments: FragmentInfo[];
  loading: boolean;
  error: AppError | null;
  refresh: () => void;
}

/** Loads `/schema` and `/fragments` for the metadata tabs. */
export function useMetadata(client: ApiClient): MetadataState {
  const [schema, setSchema] = useState<SchemaTable[]>([]);
  const [fragments, setFragments] = useState<FragmentInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([client.getSchema(), client.getFragments()])
      .then(([schemaResponse, fragmentsResponse]) => {
        if (cancelled) return;
        setSchema(schemaResponse.tables);
        setFragments(fragmentsResponse.fragments);
      })
      .catch((cause) => {
        if (!cancelled) setError(toAppError(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [client, reloadKey]);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  return { schema, fragments, loading, error, refresh };
}
