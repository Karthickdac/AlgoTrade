import { createHash } from "crypto";

const KITE_BASE_URL = "https://api.kite.trade";
const KITE_LOGIN_URL = "https://kite.zerodha.com/connect/login";

export function getLoginUrl(apiKey: string, redirectUrl: string): string {
  return `${KITE_LOGIN_URL}?v=3&api_key=${encodeURIComponent(apiKey)}&redirect_url=${encodeURIComponent(redirectUrl)}`;
}

function generateChecksum(apiKey: string, requestToken: string, apiSecret: string): string {
  return createHash("sha256").update(apiKey + requestToken + apiSecret).digest("hex");
}

async function kiteRequest(path: string, apiKey: string, accessToken: string, options: RequestInit = {}) {
  const url = `${KITE_BASE_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "X-Kite-Version": "3",
      "Authorization": `token ${apiKey}:${accessToken}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...options.headers,
    },
  });

  const data = await res.json();
  if (data.status === "error") {
    throw new Error(data.message || "Kite API error");
  }
  return data;
}

export async function generateAccessToken(
  apiKey: string,
  apiSecret: string,
  requestToken: string
): Promise<{ accessToken: string; userId: string; userName: string }> {
  const checksum = generateChecksum(apiKey, requestToken, apiSecret);

  const body = new URLSearchParams({
    api_key: apiKey,
    request_token: requestToken,
    checksum,
  });

  const res = await fetch(`${KITE_BASE_URL}/session/token`, {
    method: "POST",
    headers: {
      "X-Kite-Version": "3",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const data = await res.json();
  if (data.status === "error") {
    throw new Error(data.message || "Failed to generate access token");
  }

  return {
    accessToken: data.data.access_token,
    userId: data.data.user_id,
    userName: data.data.user_name || data.data.user_id,
  };
}

export async function getProfile(apiKey: string, accessToken: string) {
  const data = await kiteRequest("/user/profile", apiKey, accessToken);
  return data.data;
}

export async function getMargins(apiKey: string, accessToken: string) {
  const data = await kiteRequest("/user/margins", apiKey, accessToken);
  return data.data;
}

export async function getPositions(apiKey: string, accessToken: string) {
  const data = await kiteRequest("/portfolio/positions", apiKey, accessToken);
  return data.data;
}

export async function getHoldings(apiKey: string, accessToken: string) {
  const data = await kiteRequest("/portfolio/holdings", apiKey, accessToken);
  return data.data;
}

export async function getOrders(apiKey: string, accessToken: string) {
  const data = await kiteRequest("/orders", apiKey, accessToken);
  return data.data;
}

export async function getOrderTrades(apiKey: string, accessToken: string, orderId: string) {
  const data = await kiteRequest(`/orders/${orderId}/trades`, apiKey, accessToken);
  return data.data;
}

export async function placeOrder(
  apiKey: string,
  accessToken: string,
  params: {
    tradingsymbol: string;
    exchange: string;
    transaction_type: "BUY" | "SELL";
    order_type: "MARKET" | "LIMIT" | "SL" | "SL-M";
    quantity: number;
    product: "CNC" | "MIS" | "NRML";
    price?: number;
    trigger_price?: number;
    validity?: "DAY" | "IOC";
  }
) {
  const body = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined) body.append(key, String(val));
  });

  const data = await kiteRequest("/orders/regular", apiKey, accessToken, {
    method: "POST",
    body: body.toString(),
  });
  return data.data;
}

export async function modifyOrder(
  apiKey: string,
  accessToken: string,
  orderId: string,
  params: {
    order_type?: string;
    quantity?: number;
    price?: number;
    trigger_price?: number;
    validity?: string;
  }
) {
  const body = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined) body.append(key, String(val));
  });

  const data = await kiteRequest(`/orders/regular/${orderId}`, apiKey, accessToken, {
    method: "PUT",
    body: body.toString(),
  });
  return data.data;
}

export async function cancelOrder(apiKey: string, accessToken: string, orderId: string) {
  const data = await kiteRequest(`/orders/regular/${orderId}`, apiKey, accessToken, {
    method: "DELETE",
  });
  return data.data;
}
