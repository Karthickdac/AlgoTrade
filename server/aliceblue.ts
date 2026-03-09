import { createHash } from "crypto";

const BASE_URL = "https://ant.aliceblueonline.com/rest/AliceBlueAPIService/api";

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

async function apiRequest(
  path: string,
  clientId: string,
  sessionToken: string,
  options: RequestInit = {}
) {
  const url = `${BASE_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Authorization": `Bearer ${clientId} ${sessionToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  if (data.stat === "Not_Ok" || data.emsg) {
    throw new Error(data.emsg || data.message || "AliceBlue API error");
  }
  return data;
}

export async function generateSessionToken(
  clientId: string,
  apiKey: string
): Promise<{ sessionToken: string }> {
  const checksum = sha256(clientId + apiKey);

  const res = await fetch(`${BASE_URL}/customer/getUserSID`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId: clientId, userData: checksum }),
  });
  const data = await res.json();
  if (!data.sessionID || data.stat === "Not_Ok") {
    throw new Error(data.emsg || data.message || "AliceBlue auth failed");
  }
  return { sessionToken: data.sessionID };
}

export async function getProfile(clientId: string, sessionToken: string) {
  return apiRequest("/customer/accountDetails", clientId, sessionToken, { method: "GET" });
}

export async function getMargins(clientId: string, sessionToken: string) {
  const data = await apiRequest("/limits/getRmsLimits", clientId, sessionToken, { method: "GET" });
  const equity = data?.Result?.find?.((r: any) => r.symbol === "ALL") ?? data?.Result?.[0] ?? {};
  return {
    availableBalance: parseFloat(equity.net ?? equity.cash ?? "0"),
    usedMargin: parseFloat(equity.Marginused ?? "0"),
    totalBalance: parseFloat(equity.net ?? "0"),
  };
}

export async function getPositions(clientId: string, sessionToken: string) {
  const data = await apiRequest("/positionAndHoldings/positionBook", clientId, sessionToken, {
    method: "POST",
    body: JSON.stringify({ ret: "DAY" }),
  });
  const positions = Array.isArray(data) ? data : (data?.Result ?? []);
  return {
    net: positions.map((p: any) => ({
      tradingsymbol: p.Tsym ?? p.symbol,
      quantity: parseInt(p.Netqty ?? p.netqty ?? "0"),
      average_price: parseFloat(p.Netavgprc ?? p.price ?? "0"),
      last_price: parseFloat(p.LTP ?? p.ltp ?? "0"),
      pnl: parseFloat(p.urmtom ?? p.pnl ?? "0"),
      exchange: p.Exchange ?? "NFO",
    })),
  };
}

export async function getOrders(clientId: string, sessionToken: string) {
  const data = await apiRequest("/placeOrder/fetchOrderBook", clientId, sessionToken, { method: "GET" });
  const orders = Array.isArray(data) ? data : (data?.Result ?? []);
  return orders.map((o: any) => ({
    order_id: o.Nstordno ?? o.orderId,
    tradingsymbol: o.Tsym,
    transaction_type: o.Trantype === "B" ? "BUY" : "SELL",
    quantity: parseInt(o.Qty ?? "0"),
    status: o.Status,
    price: parseFloat(o.Prc ?? "0"),
  }));
}

export async function placeOrder(
  clientId: string,
  sessionToken: string,
  params: {
    tradingsymbol: string;
    exchange: string;
    transaction_type: string;
    order_type: string;
    quantity: number;
    product: string;
    price?: number;
  }
) {
  const body = {
    complexty: "regular",
    discqty: "0",
    exch: params.exchange,
    pCode: params.product === "MIS" ? "MIS" : "NRML",
    prctyp: params.order_type === "LIMIT" ? "L" : "MKT",
    price: params.price ? String(params.price) : "0",
    qty: String(params.quantity),
    ret: "DAY",
    symbol_id: params.tradingsymbol,
    trading_symbol: params.tradingsymbol,
    transtype: params.transaction_type === "BUY" ? "B" : "S",
  };
  const data = await apiRequest("/placeOrder/executePlaceOrder", clientId, sessionToken, {
    method: "POST",
    body: JSON.stringify([body]),
  });
  return { order_id: data?.[0]?.NOrdNo ?? data?.NOrdNo ?? "unknown" };
}

export async function getQuote(clientId: string, sessionToken: string, symbols: { exchange: string; symbol: string }[]) {
  const instruments = symbols.map(s => ({ exch: s.exchange, symbol: s.symbol }));
  const data = await apiRequest("/marketWatch/scripsMW", clientId, sessionToken, {
    method: "POST",
    body: JSON.stringify({ instruments }),
  });
  return (Array.isArray(data) ? data : []).map((q: any) => ({
    symbol: q.sSym,
    ltp: parseFloat(q.ltp ?? q.LTP ?? "0"),
    open: parseFloat(q.open ?? "0"),
    high: parseFloat(q.high ?? "0"),
    low: parseFloat(q.low ?? "0"),
    close: parseFloat(q.close ?? q.ltp ?? "0"),
    change: parseFloat(q.change ?? q.ch ?? "0"),
    changePct: parseFloat(q.changePer ?? q.chp ?? "0"),
  }));
}
