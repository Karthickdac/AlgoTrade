import * as zerodha from "./zerodha";
import * as aliceblue from "./aliceblue";
import * as angelone from "./angelone";
import type { BrokerConnection } from "@shared/schema";

export const SUPPORTED_BROKERS = [
  {
    id: "zerodha",
    name: "Zerodha",
    logo: "Z",
    color: "#387ED1",
    authType: "oauth",
    fields: [
      { key: "apiKey",    label: "API Key",    placeholder: "Your Kite Connect API Key" },
      { key: "apiSecret", label: "API Secret", placeholder: "Your Kite Connect API Secret" },
    ],
    description: "India's largest stockbroker. Connects via Kite Connect OAuth.",
    devUrl: "https://developers.kite.trade",
  },
  {
    id: "aliceblue",
    name: "Alice Blue",
    logo: "AB",
    color: "#0081C9",
    authType: "direct",
    fields: [
      { key: "apiKey",   label: "API Key",    placeholder: "Alice Blue API Key" },
      { key: "clientId", label: "Client ID",  placeholder: "Your Alice Blue Client ID" },
    ],
    description: "Alice Blue ANT API. Direct authentication with API Key + Client ID.",
    devUrl: "https://v2api.aliceblueonline.com",
  },
  {
    id: "angelone",
    name: "Angel One",
    logo: "AO",
    color: "#E84D3D",
    authType: "credentials",
    fields: [
      { key: "apiKey",    label: "API Key",      placeholder: "SmartAPI API Key" },
      { key: "apiSecret", label: "Client Code",  placeholder: "Your Angel One Client Code" },
    ],
    description: "Angel One SmartAPI. Requires MPIN + TOTP to connect each session.",
    devUrl: "https://smartapi.angelbroking.com",
  },
] as const;

export type SupportedBroker = typeof SUPPORTED_BROKERS[number]["id"];

export interface BrokerAdapter {
  getMargins(): Promise<{ availableBalance: number; usedMargin: number; totalBalance: number }>;
  getPositions(): Promise<{ net: any[] }>;
  getOrders(): Promise<any[]>;
  placeOrder(params: {
    tradingsymbol: string;
    exchange: string;
    transaction_type: string;
    order_type: string;
    quantity: number;
    product: string;
    price?: number;
    validity?: string;
  }): Promise<{ order_id: string }>;
}

export function getBrokerAdapter(conn: BrokerConnection): BrokerAdapter | null {
  if (!conn.accessToken || !conn.isActive) return null;

  if (conn.broker === "zerodha") {
    return {
      getMargins:  () => zerodha.getMargins(conn.apiKey, conn.accessToken!).then((d: any) => ({
        availableBalance: d?.equity?.available?.live_balance ?? d?.equity?.net ?? 0,
        usedMargin: d?.equity?.utilised?.debits ?? 0,
        totalBalance: d?.equity?.net ?? 0,
      })),
      getPositions: () => zerodha.getPositions(conn.apiKey, conn.accessToken!),
      getOrders:    () => zerodha.getOrders(conn.apiKey, conn.accessToken!),
      placeOrder:   (params) => zerodha.placeOrder(conn.apiKey, conn.accessToken!, {
        tradingsymbol: params.tradingsymbol,
        exchange: params.exchange,
        transaction_type: params.transaction_type as any,
        order_type: params.order_type as any,
        quantity: params.quantity,
        product: params.product as any,
        validity: (params.validity ?? "DAY") as any,
        price: params.price,
      }),
    };
  }

  if (conn.broker === "aliceblue") {
    const clientId = conn.extra?.clientId ?? conn.apiKey;
    const sessionToken = conn.accessToken!;
    return {
      getMargins:   () => aliceblue.getMargins(clientId, sessionToken),
      getPositions: () => aliceblue.getPositions(clientId, sessionToken),
      getOrders:    () => aliceblue.getOrders(clientId, sessionToken),
      placeOrder:   (params) => aliceblue.placeOrder(clientId, sessionToken, params),
    };
  }

  if (conn.broker === "angelone") {
    const jwtToken = conn.accessToken!;
    return {
      getMargins:   () => angelone.getMargins(jwtToken),
      getPositions: () => angelone.getPositions(jwtToken),
      getOrders:    () => angelone.getOrders(jwtToken),
      placeOrder:   (params) => angelone.placeOrder(jwtToken, {
        ...params,
        symboltoken: params.tradingsymbol,
      }),
    };
  }

  return null;
}

export async function connectBrokerDirect(
  broker: string,
  apiKey: string,
  extra: Record<string, string>
): Promise<{ accessToken: string }> {
  if (broker === "aliceblue") {
    const clientId = extra.clientId;
    if (!clientId) throw new Error("Client ID is required for Alice Blue");
    const { sessionToken } = await aliceblue.generateSessionToken(clientId, apiKey);
    return { accessToken: sessionToken };
  }
  if (broker === "angelone") {
    const { password, totp, clientCode } = extra;
    if (!clientCode || !password || !totp) {
      throw new Error("Client Code, Password, and TOTP are required for Angel One");
    }
    const { jwtToken } = await angelone.login(apiKey, clientCode, password, totp);
    return { accessToken: jwtToken };
  }
  throw new Error(`Broker ${broker} does not support direct connect`);
}
