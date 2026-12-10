import { useEffect, useState } from "react";
import { type MarketConnectionState } from "../services/binance";
import {
  type CombinedStreamMessage,
  type SpotTicker24h,
  toNumber
} from "../services/marketAnalysis";

type GridTradeTick = {
  price: number;
  quantity: number;
  side: "BUY" | "SELL";
  timestamp: number;
};

type GridMarketState = {
  currentPrice: number;
  change24h: number | null;
  connectionState: MarketConnectionState;
  statusNote: string;
  lastUpdatedAt: number | null;
  latestTrade: GridTradeTick | null;
};

const SPOT_BASE = "https://api.binance.com";
const SPOT_WS_BASE = "wss://stream.binance.com:9443/stream?streams=";

function calculateChange24h(lastPrice: number, openPrice: number): number | null {
  if (!Number.isFinite(lastPrice) || !Number.isFinite(openPrice) || openPrice <= 0) {
    return null;
  }

  return ((lastPrice - openPrice) / openPrice) * 100;
}

export function useBinanceGridMarket(symbol: string): GridMarketState {
  const [state, setState] = useState<GridMarketState>(() => ({
    currentPrice: 0,
    change24h: null,
    connectionState: "connecting",
    statusNote: "Connecting Binance Market flow...",
    lastUpdatedAt: null,
    latestTrade: null
  }));

  useEffect(() => {
    let ignore = false;
    let reconnectTimer = 0;
    let socket: WebSocket | null = null;

    setState({
      currentPrice: 0,
      change24h: null,
      connectionState: "connecting",
      statusNote: "Connecting Binance REST / WebSocket Market...",
      lastUpdatedAt: null,
      latestTrade: null
    });

    const hydrateTicker = async () => {
      try {
        const response = await fetch(`${SPOT_BASE}/api/v3/ticker/24hr?symbol=${symbol}`);
        if (!response.ok) {
          throw new Error(`${response.status}`);
        }

        const ticker = (await response.json()) as SpotTicker24h;
        if (ignore) {
          return;
        }

        const lastPrice = toNumber(ticker.lastPrice);
        const change24h = toNumber(ticker.priceChangePercent);

        setState((current) => ({
          ...current,
          currentPrice: lastPrice || current.currentPrice,
          change24h: Number.isFinite(change24h) ? change24h : current.change24h,
          statusNote: "already Load Binance 24H Market, In progress Waiting Live increment flow. ",
          lastUpdatedAt: Date.now()
        }));
      } catch {
        if (ignore) {
          return;
        }

        setState((current) => ({
          ...current,
          connectionState: "fallback",
          statusNote: current.currentPrice > 0
            ? "Binance REST initialize Failed, Current keep Recent first Real Price, Waiting Live flow Restore. "
            : "Binance REST initialize Failed, Current No Available Real Price, no more revert to Local take possession of position particle used between an adverb and a verb or adjective. "
        }));
      }
    };

    const connect = () => {
      if (ignore) {
        return;
      }

      socket = new WebSocket(
        `${SPOT_WS_BASE}${symbol.toLowerCase()}@miniTicker/${symbol.toLowerCase()}@aggTrade`
      );

      socket.onopen = () => {
        if (ignore) {
          return;
        }

        setState((current) => ({
          ...current,
          connectionState: "connecting",
          statusNote: "Binance WebSocket Connected, Waiting head Live quote a price. "
        }));
      };

      socket.onmessage = (event) => {
        if (ignore) {
          return;
        }

        const message = JSON.parse(event.data) as CombinedStreamMessage;
        const now = Date.now();

        if (message.data.e === "24hrMiniTicker") {
          const ticker = message.data;
          const lastPrice = toNumber(ticker.c);
          const openPrice = toNumber(ticker.o);

          setState((current) => ({
            ...current,
            currentPrice: lastPrice || current.currentPrice,
            change24h: calculateChange24h(lastPrice, openPrice),
            connectionState: "live",
            statusNote: "Binance Live ticker online, Current price continue Refresh. ",
            lastUpdatedAt: now
          }));
          return;
        }

        if (message.data.e === "aggTrade") {
          const trade = message.data;
          const price = toNumber(trade.p);
          const quantity = toNumber(trade.q);
          setState((current) => ({
            ...current,
            currentPrice: price || current.currentPrice,
            connectionState: "live",
            statusNote: "Binance aggTrade online, Grid engine press Real sale price impel. ",
            lastUpdatedAt: trade.T || now,
            latestTrade: {
              price,
              quantity,
              side: trade.m ? "SELL" : "BUY",
              timestamp: trade.T || now
            }
          }));
        }
      };

      socket.onerror = () => {
        if (ignore) {
          return;
        }

        setState((current) => ({
          ...current,
          connectionState: "fallback",
          statusNote:
            current.currentPrice > 0
              ? "Binance WebSocket Error, Current keep Recent first Real Price and Waiting Auto reconnect. "
              : "Binance WebSocket Error, Current still not get Real Price, Waiting Auto reconnect. "
        }));
      };

      socket.onclose = () => {
        if (ignore) {
          return;
        }

        setState((current) => ({
          ...current,
          connectionState: "fallback",
          statusNote:
            current.currentPrice > 0
              ? "Binance WebSocket already Disconnected, 3 second after Auto reconnect; Current keep Recent first Real Price. "
              : "Binance WebSocket already Disconnected, 3 second after Auto reconnect; Current No Available Real Price. "
        }));
        reconnectTimer = window.setTimeout(connect, 3000);
      };
    };

    void hydrateTicker();
    connect();

    return () => {
      ignore = true;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [symbol]);

  return state;
}
