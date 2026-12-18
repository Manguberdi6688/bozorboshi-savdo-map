// The single source of app data. Everything lives in the shared cloud database:
// reads go through one query (row access rules decide what each role gets), writes go
// through database actions that keep stock, debt and cash consistent for the whole team.
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { createAgent as createAgentAccount, updateAgent as updateAgentAccount } from "./agents.functions";
import type { AgentCredentials } from "./agent-auth";
import * as rules from "./logic";
import { normalizePermissions } from "./permissions";
import { EMPTY } from "./seed";
import { ACCOUNTS, type Account, type Client, type Data, type Me, type Payments, type Product, type Role, type StaffMember } from "./types";

const ACTIVE_MS = 2 * 60 * 60 * 1000;
const GENERIC = "Xatolik yuz berdi. Qayta urinib ko'ring.";

const asAccount = (v: string | null): Account => (ACCOUNTS.find((a) => a === v) ?? "naqd");

function asBalances(v: unknown): Payments {
  const o = v != null && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const n = (k: Account) => (typeof o[k] === "number" ? o[k] : 0);
  return { naqd: n("naqd"), karta: n("karta"), bank: n("bank") };
}

async function fetchData(): Promise<Data> {
  // One read for every role: row access rules return only what the person's role and switches allow.
  const [products, costs, clients, orders, cash, visits, profiles, roles, balance, returns, agentNames, expeditors] = await Promise.all([
    supabase.from("products").select("*").order("created_at", { ascending: false }).order("name"),
    supabase.from("product_costs").select("*"),
    supabase.rpc("list_clients"),
    supabase.from("orders").select("*, order_items(*)").order("created_at", { ascending: false }).limit(500),
    supabase.from("cash_ops").select("*").order("created_at", { ascending: false }).limit(1000),
    supabase.from("visits").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("profiles").select("*").order("created_at"),
    supabase.from("user_roles").select("user_id, role"),
    supabase.rpc("cash_balances"),
    supabase.from("returns").select("*, return_items(*)").order("created_at", { ascending: false }).limit(500),
    supabase.rpc("list_agent_names"),
    supabase.rpc("list_expeditors"),
  ]);
  for (const r of [products, costs, clients, orders, cash, visits, profiles, roles, balance, returns, agentNames, expeditors]) {
    if (r.error) throw new Error(GENERIC, { cause: r.error });
  }

  const cost = new Map((costs.data ?? []).map((c) => [c.product_id, c.cost_price]));
  const role = new Map((roles.data ?? []).map((r) => [r.user_id, r.role]));
  const now = Date.now();
  const people = profiles.data ?? [];
  const staff: StaffMember[] = people.map((p) => ({
    id: p.id,
    name: p.name || p.login || p.email,
    email: p.email,
    login: p.login,
    region: p.region,
    role: role.get(p.id) ?? null,
    permissions: normalizePermissions(p.permissions),
  }));

  return {
    products: (products.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      unit: p.unit,
      costPrice: cost.get(p.id) ?? 0,
      salePrice: p.sale_price,
      stock: p.stock,
    })),
    clients: (clients.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      region: c.region,
      owner: c.owner,
      address: c.address,
      phone: c.phone,
      debt: c.debt,
      ...(c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng } : {}),
    })),
    agents: people
      .filter((p) => role.get(p.id) === "agent")
      .map((p) => ({
        id: p.id,
        name: p.name || p.email,
        phone: p.phone,
        region: p.region,
        lat: p.lat,
        lng: p.lng,
        lastSeen: p.last_seen,
        active: p.last_seen != null && now - Date.parse(p.last_seen) < ACTIVE_MS,
      })),
    visits: (visits.data ?? []).map((v) => ({
      id: v.id,
      agentId: v.agent_id,
      clientId: v.client_id,
      time: v.created_at,
      result: v.result,
    })),
    orders: (orders.data ?? []).map((o) => ({
      id: o.id,
      number: o.number,
      clientId: o.client_id,
      agentId: o.agent_id,
      date: o.created_at,
      total: o.total,
      paid: o.paid,
      payments: { naqd: o.paid_naqd, karta: o.paid_karta, bank: o.paid_bank },
      deliveryStatus: o.delivery_status === "delivered" ? "delivered" : o.delivery_status === "new" ? "new" : "confirmed",
      deliveredAt: o.delivered_at,
      expeditorId: o.expeditor_id,
      stockDeducted: o.stock_deducted,
      items: o.order_items.map((it) => ({
        id: it.id,
        productId: it.product_id ?? it.id,
        name: it.name,
        unit: it.unit,
        qty: it.qty,
        price: it.price,
      })),
    })),
    cash: (cash.data ?? []).map((c) => ({
      id: c.id,
      type: c.type === "chiqim" ? "chiqim" : "kirim",
      account: asAccount(c.account),
      amount: c.amount,
      date: c.created_at,
      note: c.note,
    })),
    orderSeq: orders.data?.[0]?.number ?? EMPTY.orderSeq,
    staff,
    returns: (returns.data ?? []).map((r) => ({
      id: r.id,
      orderId: r.order_id,
      clientId: r.client_id,
      date: r.created_at,
      total: r.total,
      refund: r.refund,
      refundFrom: r.refund_account ? asAccount(r.refund_account) : null,
      items: r.return_items.map((it) => ({
        itemId: it.order_item_id,
        name: it.name,
        unit: it.unit,
        qty: it.qty,
        price: it.price,
      })),
    })),
    balances: asBalances(balance.data),
    agentNames: Object.fromEntries((agentNames.data ?? []).map((a) => [a.id, a.name])),
    expeditors: (expeditors.data ?? []).map((e) => ({ id: e.id, name: e.name })),
  };
}

export const dataQuery = queryOptions({ queryKey: ["data"], queryFn: fetchData, staleTime: 15_000 });

/** Who is signed in and their role. Also gives the Rahbar role to the first person in while nobody holds it. */
export async function fetchMe(id: string, email: string): Promise<Me> {
  const [role, profile] = await Promise.all([
    supabase.rpc("claim_role"),
    supabase.from("profiles").select("name, permissions").eq("id", id).maybeSingle(),
  ]);
  if (role.error) throw new Error(GENERIC, { cause: role.error });
  if (profile.error) throw new Error(GENERIC, { cause: profile.error });
  return {
    id,
    email,
    name: profile.data?.name || email,
    role: role.data ?? null,
    permissions: normalizePermissions(profile.data?.permissions),
  };
}

/** Loaded by the signed-in layout's loader; `ready` is kept for date/"today" output. */
export function useData(): { data: Data; ready: boolean } {
  const { data } = useSuspenseQuery(dataQuery);
  return { data, ready: true };
}

// Messages raised by our own database actions are Uzbek and safe to show; anything else is not.
function fail(error: { code?: string; message: string } | null) {
  if (!error) return;
  console.error(error);
  throw new Error(error.code === "P0001" ? error.message : GENERIC);
}

const ctx = (): rules.Ctx => ({ now: new Date().toISOString(), id: () => crypto.randomUUID() });

/**
 * Every change to the data. Each action first runs the rule from logic.ts on what is on
 * screen (instant Uzbek message), then the database action, which re-checks it for real.
 */
export function useActions() {
  const qc = useQueryClient();
  const createAgentFn = useServerFn(createAgentAccount);
  const updateAgentFn = useServerFn(updateAgentAccount);
  const current = () => qc.getQueryData(dataQuery.queryKey) ?? EMPTY;
  const refresh = () => qc.invalidateQueries({ queryKey: dataQuery.queryKey });

  return {
    async createOrder(input: rules.OrderInput) {
      rules.createOrder(current(), input, ctx());
      const before = new Set(current().orders.map((o) => o.id));
      const { error } = await supabase.rpc("place_order", {
        p_client: input.clientId,
        p_items: input.items.map((it) => ({
          product_id: it.productId,
          qty: it.qty,
          ...(it.price != null ? { price: it.price } : {}),
        })),
        p_payments: input.payments,
        ...(input.agentId ? { p_agent: input.agentId } : {}),
      });
      fail(error);
      await refresh();
      // The saved order as the database wrote it, for the receipt.
      return current().orders.find((o) => !before.has(o.id) && o.clientId === input.clientId);
    },
    /** Operator: saves quantity changes, assigns the Ekspeditor and locks the order into delivery. */
    async confirmOrder(orderId: string, input: rules.ConfirmInput) {
      rules.confirmOrder(current(), orderId, input);
      const items = Object.entries(input.qty ?? {}).map(([item_id, qty]) => ({ item_id, qty }));
      const { error } = await supabase.rpc("confirm_order", {
        p_order: orderId,
        ...(input.expeditorId ? { p_expeditor: input.expeditorId } : {}),
        ...(items.length > 0 ? { p_items: items } : {}),
      });
      fail(error);
      await refresh();
    },
    async deliverOrder(orderId: string) {
      rules.deliverOrder(current(), orderId, ctx());
      fail((await supabase.rpc("deliver_order", { p_order: orderId })).error);
      await refresh();
    },
    async collectDeliveryPayment(orderId: string, payment: Pick<Payments, "naqd" | "karta">) {
      rules.collectDeliveryPayment(current(), orderId, payment, ctx());
      if (payment.naqd + payment.karta > 0) {
        fail((await supabase.rpc("collect_delivery_payment", { p_order: orderId, p_naqd: payment.naqd, p_karta: payment.karta })).error);
      }
      await refresh();
    },
    async payDebt(clientId: string, payments: Payments) {
      rules.payDebt(current(), clientId, payments, ctx());
      fail((await supabase.rpc("receive_payment", { p_client: clientId, p_payments: payments })).error);
      await refresh();
    },
    /** Rahbar only: goods go back to stock, the amount comes off the shop's debt. */
    async processReturn(input: rules.ReturnInput) {
      rules.processReturn(current(), input, ctx());
      const { error } = await supabase.rpc("process_return", {
        p_order: input.orderId,
        p_items: input.items.map((it) => ({ item_id: it.itemId, qty: it.qty })),
        p_refund_account: input.refundFrom,
      });
      fail(error);
      await refresh();
    },
    async addProduct(input: Omit<Product, "id">) {
      rules.addProduct(current(), input, ctx());
      const { error } = await supabase.rpc("add_product", {
        p_name: input.name,
        p_unit: input.unit,
        p_cost: input.costPrice,
        p_sale: input.salePrice,
        p_stock: input.stock,
      });
      fail(error);
      await refresh();
    },
    async updateProduct(id: string, input: Omit<Product, "id">) {
      rules.updateProduct(current(), id, input);
      const { error } = await supabase.rpc("update_product", {
        p_id: id,
        p_name: input.name,
        p_unit: input.unit,
        p_cost: input.costPrice,
        p_sale: input.salePrice,
        p_stock: input.stock,
      });
      fail(error);
      await refresh();
    },
    /** Prixod: the database adds the arrived quantity to the current stock. */
    async receiveStock(id: string, qty: number) {
      rules.receiveStock(current(), id, qty);
      fail((await supabase.rpc("receive_stock", { p_id: id, p_qty: qty })).error);
      await refresh();
    },
    async addClient(input: Omit<Client, "id" | "debt">) {
      rules.addClient(current(), input, ctx());
      const { error } = await supabase.rpc("add_client", {
        p_name: input.name,
        p_owner: input.owner,
        p_address: input.address,
        p_phone: input.phone,
      });
      fail(error);
      await refresh();
    },
    /** "Do'kon qo'shish": a new shop in a region, or a new name/location for an existing one. */
    async registerShop(input: rules.ShopInput) {
      rules.registerShop(current(), input, ctx());
      const { error } = await supabase.rpc("register_shop", {
        p_region: input.region.trim(),
        p_name: input.name.trim(),
        ...(input.clientId ? { p_client: input.clientId } : {}),
        ...(input.pos ? { p_lat: input.pos.lat, p_lng: input.pos.lng } : {}),
      });
      fail(error);
      await refresh();
    },
    async addCashOp(input: { type: "kirim" | "chiqim"; account: Account; amount: number; note: string }) {
      rules.addCashOp(current(), input, ctx());
      const { error } = await supabase.rpc("add_cash_entry", {
        p_type: input.type,
        p_amount: input.amount,
        p_note: input.note,
        p_account: input.account,
      });
      fail(error);
      await refresh();
    },
    async checkIn(clientId: string, result: string, pos: { lat: number; lng: number } | null) {
      const { error } = await supabase.rpc("check_in", {
        p_client: clientId,
        p_result: result,
        ...(pos ? { p_lat: pos.lat, p_lng: pos.lng } : {}),
      });
      fail(error);
      await refresh();
    },
    async addAgent(input: AgentCredentials) {
      const result = await createAgentFn({ data: input });
      if (!result.ok) throw new Error(result.error);
      await refresh();
    },
    async editAgent(id: string, input: AgentCredentials) {
      const result = await updateAgentFn({ data: { ...input, id } });
      if (!result.ok) throw new Error(result.error);
      await refresh();
    },
    async setRole(userId: string, role: Role | null) {
      const { error } = role
        ? await supabase.rpc("set_user_role", { p_user: userId, p_role: role })
        : await supabase.rpc("revoke_user_access", { p_user: userId });
      fail(error);
      await refresh();
    },
    async resetData() {
      fail((await supabase.rpc("reset_data")).error);
      await refresh();
    },
  };
}

/** Runs a form's save once (double taps are ignored), then shows the result. */
export function useSubmit() {
  const busy = useRef(false);
  return async (save: () => Promise<void>, ok: string, onDone?: () => void) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await save();
      toast.success(ok);
      onDone?.();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      busy.current = false;
    }
  };
}

const LIVE_TABLES = ["products", "clients", "orders", "cash_ops", "visits", "user_roles", "profiles"] as const;

/** Refetches when anyone on the team changes something. Mount once, in the signed-in layout. */
export function useLiveUpdates() {
  const qc = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let accessChanged = false;
    // One order touches several tables: wait for the burst to end, then refetch once.
    const ring = (table: string) => {
      if (table === "user_roles" || table === "profiles") accessChanged = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        void qc.invalidateQueries();
        if (accessChanged) {
          accessChanged = false;
          void router.invalidate();
        }
      }, 300);
    };

    let channel = supabase.channel(`live-${Math.random().toString(36).slice(2)}`);
    for (const table of LIVE_TABLES) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, () => ring(table));
    }
    // Changes made while the connection was down are not replayed: refetch after every reconnect.
    let joined = false;
    channel.subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      if (joined) ring("orders");
      joined = true;
    });

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [qc, router]);
}

export function errText(e: unknown): string {
  return e instanceof Error ? e.message : GENERIC;
}
