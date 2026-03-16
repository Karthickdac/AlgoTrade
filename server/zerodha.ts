import { createHash } from "crypto";

const KITE_BASE_URL = "https://api.kite.trade";
const KITE_LOGIN_URL = "https://kite.zerodha.com/connect/login";

export function getLoginUrl(apiKey: string): string {
  return `${KITE_LOGIN_URL}?v=3&api_key=${encodeURIComponent(apiKey)}`;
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

  console.log(`[zerodha] generateAccessToken → api_key=${apiKey.slice(0, 6)}**** request_token=${requestToken.slice(0, 6)}**** checksum=${checksum.slice(0, 10)}****`);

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

  const rawText = await res.text();
  let data: any;
  try { data = JSON.parse(rawText); } catch { data = { status: "error", message: rawText }; }

  console.log(`[zerodha] token exchange HTTP ${res.status} → status=${data.status} message=${data.message ?? "(none)"} error_type=${data.error_type ?? "(none)"}`);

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

// instrument is "NSE:NIFTY 50", "NSE:NIFTY BANK", "BSE:SENSEX", etc.
export async function getQuotes(apiKey: string, accessToken: string, instruments: string[]) {
  const params = instruments.map(i => `i=${encodeURIComponent(i)}`).join("&");
  const data = await kiteRequest(`/quote?${params}`, apiKey, accessToken);
  return data.data as Record<string, {
    instrument_token: number;
    last_price: number;
    ohlc: { open: number; high: number; low: number; close: number };
    volume: number;
    oi: number;
    change: number;
    timestamp: string;
  }>;
}

export async function getOHLC(apiKey: string, accessToken: string, instruments: string[]) {
  const params = instruments.map(i => `i=${encodeURIComponent(i)}`).join("&");
  const data = await kiteRequest(`/quote/ohlc?${params}`, apiKey, accessToken);
  return data.data as Record<string, {
    instrument_token: number;
    last_price: number;
    ohlc: { open: number; high: number; low: number; close: number };
  }>;
}

export async function getLTP(apiKey: string, accessToken: string, instruments: string[]) {
  const params = instruments.map(i => `i=${encodeURIComponent(i)}`).join("&");
  const data = await kiteRequest(`/quote/ltp?${params}`, apiKey, accessToken);
  return data.data as Record<string, { instrument_token: number; last_price: number }>;
}

// instrument_token: 256265 = NIFTY 50, 260105 = NIFTY BANK
// interval: "minute", "3minute", "5minute", "10minute", "15minute", "30minute", "60minute", "day"
export async function getHistoricalData(
  apiKey: string,
  accessToken: string,
  instrumentToken: number,
  interval: string,
  from: Date,
  to: Date,
  continuous: boolean = false
) {
  // Zerodha API expects IST (UTC+5:30) formatted timestamps
  const fmt = (d: Date) => {
    const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
    return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, "0")}-${String(ist.getUTCDate()).padStart(2, "0")} ` +
      `${String(ist.getUTCHours()).padStart(2, "0")}:${String(ist.getUTCMinutes()).padStart(2, "0")}:${String(ist.getUTCSeconds()).padStart(2, "0")}`;
  };

  const params = new URLSearchParams({
    from: fmt(from),
    to: fmt(to),
    continuous: continuous ? "1" : "0",
  });

  const data = await kiteRequest(
    `/instruments/historical/${instrumentToken}/${interval}?${params}`,
    apiKey,
    accessToken
  );

  return (data.data?.candles || []) as Array<[string, number, number, number, number, number, number]>;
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

// Tracked instruments
export const TRACKED_INSTRUMENTS = [
  { symbol: "NIFTY 50",   exchange: "NSE", quoteKey: "NSE:NIFTY 50",   token: 256265 },
  { symbol: "NIFTY BANK", exchange: "NSE", quoteKey: "NSE:NIFTY BANK",  token: 260105 },
];
