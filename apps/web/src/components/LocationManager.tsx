import { createContext, useCallback, useContext, useEffect, type ReactNode } from "react";
import { useDispatch } from "../state/store.js";

const LocationRequestContext = createContext<(skip?: boolean) => void>(() => {});

export function useLocationRequest(): (skip?: boolean) => void {
  return useContext(LocationRequestContext);
}

export function LocationManager({ children }: { children: ReactNode }) {
  const dispatch = useDispatch();

  const request = useCallback(
    (skip?: boolean) => {
      if (skip) {
        dispatch({ type: "dismiss-prompt" });
        return;
      }
      if (!navigator.geolocation) {
        dispatch({ type: "permission", permission: "RESTRICTED" });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          dispatch({
            type: "permission",
            permission: "GRANTED",
            location: { lat: position.coords.latitude, lon: position.coords.longitude },
          });
        },
        (error) => {
          dispatch({ type: "permission", permission: error.code === 1 ? "DENIED" : "RESTRICTED" });
        },
        { enableHighAccuracy: false, maximumAge: 60_000, timeout: 8_000 },
      );
    },
    [dispatch],
  );

  useEffect(() => {
    let cancelled = false;
    const permissions = navigator.permissions;
    if (!permissions?.query) return;
    permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (cancelled) return;
        if (status.state === "granted") request();
        if (status.state === "denied") dispatch({ type: "permission", permission: "DENIED" });
      })
      .catch(() => {
        /* Stay UNKNOWN until the person chooses. */
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, request]);

  return <LocationRequestContext.Provider value={request}>{children}</LocationRequestContext.Provider>;
}
