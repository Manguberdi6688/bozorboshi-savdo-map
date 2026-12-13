import { getRouteApi } from "@tanstack/react-router";

const api = getRouteApi("/_authenticated");

/** The signed-in person, for components under the signed-in layout. */
export function useMe() {
  return api.useRouteContext().me;
}
