import type { AgentPermissions } from "./permissions";

export type Role = "rahbar" | "agent" | "ekspeditor" | "operator";

/** The signed-in person. `role` is null until a Rahbar approves the account. */
export type Me = { id: string; email: string; name: string; role: Role | null; permissions: AgentPermissions };

export type StaffMember = {
  id: string;
  name: string;
  email: string;
  login: string;
  region: string;
  role: Role | null;
  permissions: AgentPermissions;
};

/** Where received money sits. Unpaid money is "nasiya": it becomes the shop's debt, not an account. */
export const ACCOUNTS = ["naqd", "karta", "bank"] as const;
export type Account = (typeof ACCOUNTS)[number];
export type Payments = Record<Account, number>;

export type Product = {
  id: string;
  name: string;
  unit: string;
  costPrice: number;
  salePrice: number;
  stock: number;
};

export type Client = {
  id: string;
  name: string;
  /** Hudud the shop belongs to; empty for shops added before regions existed. */
  region: string;
  owner: string;
  address: string;
  phone: string;
  debt: number;
  lat?: number;
  lng?: number;
};

export type Agent = {
  id: string;
  name: string;
  phone: string;
  region: string;
  lat: number | null;
  lng: number | null;
  lastSeen: string | null;
  active: boolean;
};

export type Visit = {
  id: string;
  agentId: string;
  clientId: string;
  time: string;
  result: string;
};

export type OrderItem = {
  id: string;
  productId: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
};

export type Order = {
  id: string;
  number: number;
  clientId: string;
  agentId: string | null;
  date: string;
  items: OrderItem[];
  total: number;
  /** Sum of `payments`; the rest of `total` went to the shop's debt (nasiya). */
  paid: number;
  payments: Payments;
  /** "new" waits for the Operator; "confirmed" is in the delivery queue. */
  deliveryStatus: "new" | "confirmed" | "delivered";
  deliveredAt: string | null;
  /** The Ekspeditor the Operator assigned on confirming; null means any Ekspeditor may deliver it. */
  expeditorId: string | null;
  /** Legacy orders already deducted stock when they were created. */
  stockDeducted: boolean;
};

export type ReturnItem = { itemId: string; name: string; unit: string; qty: number; price: number };

/** Goods a shop gave back from one order. Only a Rahbar can make or see these. */
export type ReturnDoc = {
  id: string;
  orderId: string;
  clientId: string;
  date: string;
  items: ReturnItem[];
  total: number;
  /** Part of `total` above the shop's debt, paid back to the shop from `refundFrom`. */
  refund: number;
  refundFrom: Account | null;
};

export type CashOp = {
  id: string;
  type: "kirim" | "chiqim";
  account: Account;
  amount: number;
  date: string;
  note: string;
};

export type Data = {
  products: Product[];
  clients: Client[];
  agents: Agent[];
  visits: Visit[];
  orders: Order[];
  cash: CashOp[];
  returns: ReturnDoc[];
  orderSeq: number;
  /** Everyone with an account; a Rahbar sees all, others only themselves. */
  staff: StaffMember[];
  /** Balance of each account over all entries (zeros for people who may not see cash). */
  balances: Payments;
  /** Agent id -> name, for people who see every agent's orders (empty for the rest). */
  agentNames: Record<string, string>;
  /** Ekspeditors an order can be assigned to (empty for people who do not confirm orders). */
  expeditors: { id: string; name: string }[];
};
