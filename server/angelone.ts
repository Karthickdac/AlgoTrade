const BASE_URL = "https://apiconnect.angelone.in";

async function apiRequest(
  path: string,
  jwtToken: string,
  options: RequestInit = {}
) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Authorization": `Bearer ${jwtToken}`,
      "Content-Type": "application/json",
      "Accept": "application/json",
      "X-UserType": "USER",
      "X-SourceID": "WEB",
      "X-ClientLocalIP": "127.0.0.1",
      "X-ClientPublicIP": "127.0.0.1",
      "X-MACAddress": "AA:BB:CC:DD:EE:FF",
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  if (data.status === false && data.errorcode && data.errorcode !== "AB1010") {
    throw new Error(data.message || "AngelOne API error");
  }
  return data;
}

export async function login(
  apiKey: string,
  clientCode: string,
  password: string,
  totp: string
): Promise<{ jwtToken: string; refreshToken: string; feedToken: string }> {
  const res = await fetch(`${BASE_URL}/rest/auth/angelbroking/user/v1/loginByPassword`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "X-UserType": "USER",
      "X-SourceID": "WEB",
      "X-ClientLocalIP": "127.0.0.1",
      "X-ClientPublicIP": "127.0.0.1",
      "X-MACAddress": "AA:BB:CC:DD:EE:FF",
      "X-PrivateKey": apiKey,
    },
    body: JSON.stringify({ clientcode: clientCode, password, totp }),
  });
  const data = await res.json();
  if (!data.status || !data.data?.jwtToken) {
    throw new Error(data.message || "AngelOne login failed");
  }
  return {
    jwtToken: data.data.jwtToken,
    refreshToken: data.data.refreshToken,
    feedToken: data.data.feedToken,
  };
}

export async function getProfile(jwtToken: string, clientCode: string) {
  const data = await apiRequest(
    `/rest/secure/angelbroking/user/v1/getProfile`,
    jwtToken,
    { method: "GET", headers: { "X-ClientCode": clientCode } }
  );
  return data.data;
}

export async function getMargins(jwtToken: string) {
  const data = await apiRequest(
    `/rest/secure/angelbroking/user/v1/getRMS`,
    jwtToken,
    { method: "GET" }
  );
  const d = data.data ?? {};
  return {
    availableBalance: parseFloat(d.availablecash ?? d.net ?? "0"),
    usedMargin: parseFloat(d.utiliseddebits ?? "0"),
    totalBalance: parseFloat(d.availablecash ?? "0"),
  };
}

export async function getPositions(jwtToken: string) {
  const data = await apiRequest(
    `/rest/secure/angelbroking/order/v1/getPosition`,
    jwtToken,
    { method: "GET" }
  );
  const positions = Array.isArray(data.data) ? data.data : [];
  return {
    net: positions.map((p: any) => ({
      tradingsymbol: p.tradingsymbol,
      quantity: parseInt(p.netqty ?? "0"),
      average_price: parseFloat(p.netprice ?? p.averageprice ?? "0"),
      last_price: parseFloat(p.ltp ?? "0"),
      pnl: parseFloat(p.unrealised ?? p.pnl ?? "0"),
      exchange: p.exchange,
    })),
  };
}

export async function getOrders(jwtToken: string) {
  const data = await apiRequest(
    `/rest/secure/angelbroking/order/v1/getOrderBook`,
    jwtToken,
    { method: "GET" }
  );
  const orders = Array.isArray(data.data) ? data.data : [];
  return orders.map((o: any) => ({
    order_id: o.orderid,
    tradingsymbol: o.tradingsymbol,
    transaction_type: o.transactiontype,
    quantity: parseInt(o.quantity ?? "0"),
    status: o.status,
    price: parseFloat(o.price ?? "0"),
  }));
}

export async function placeOrder(
  jwtToken: string,
  params: {
    tradingsymbol: string;
    symboltoken: string;
    exchange: string;
    transaction_type: string;
    order_type: string;
    quantity: number;
    product: string;
    price?: number;
  }
) {
  const body = {
    variety: "NORMAL",
    tradingsymbol: params.tradingsymbol,
    symboltoken: params.symboltoken,
    transactiontype: params.transaction_type,
    exchange: params.exchange,
    ordertype: params.order_type === "MARKET" ? "MARKET" : "LIMIT",
    producttype: params.product === "MIS" ? "INTRADAY" : "CARRYFORWARD",
    duration: "DAY",
    price: params.price ? String(params.price) : "0",
    squareoff: "0",
    stoploss: "0",
    quantity: String(params.quantity),
  };
  const data = await apiRequest(
    `/rest/secure/angelbroking/order/v1/placeOrder`,
    jwtToken,
    { method: "POST", body: JSON.stringify(body) }
  );
  return { order_id: data.data?.orderid ?? "unknown" };
}

export async function getLTP(jwtToken: string, exchange: string, symboltoken: string, tradingsymbol: string) {
  const data = await apiRequest(
    `/rest/secure/angelbroking/order/v1/getLtpData`,
    jwtToken,
    {
      method: "POST",
      body: JSON.stringify({ exchange, tradingsymbol, symboltoken }),
    }
  );
  return parseFloat(data.data?.ltp ?? "0");
}
