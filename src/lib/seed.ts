import type { Data } from "./types";

/** Data before anything is loaded. Demo rows live in the database migration, not here. */
export const EMPTY: Data = {
  products: [],
  clients: [],
  agents: [],
  visits: [],
  orders: [],
  cash: [],
  returns: [],
  orderSeq: 1000,
  staff: [],
  balances: { naqd: 0, karta: 0, bank: 0 },
  agentNames: {},
  expeditors: [],
};
