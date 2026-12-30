import { NextResponse } from "next/server";

export const revalidate = 900;

type FxRate = { date: string; base: string; quote: string; rate: number };
type GoldPrice = {
  type: string;
  name_tr: string;
  buy: number;
  sell: number;
  change_percent?: number | null;
  change_amount?: number | null;
  source?: string;
};

const FX_API = "https://api.frankfurter.dev/v2/rates";
const GOLD_API = "https://turkpidya.com/wp-json/turkpidya-data/v1/gold?category=gram&app=azmettv";
const GOLD_CREDIT = "https://turkpidya.com/gold-prices/?utm_source=api&utm_medium=credit&utm_campaign=gold&utm_content=azmettv";
const FX_CREDIT = "https://www.frankfurter.dev/";

function dateMinusDays(date: string, days: number) {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}

export async function GET() {
  const now = new Date();
  const timeout = AbortSignal.timeout(9000);
  const fxCurrentPromise = fetch(`${FX_API}?base=USD&quotes=TRY`, {
    next: { revalidate: 3600 }, signal: timeout
  }).then(async (response) => {
    if (!response.ok) throw new Error("Frankfurter HTTP " + response.status);
    return response.json() as Promise<FxRate[]>;
  });

  const goldPromise = fetch(GOLD_API, {
    next: { revalidate: 1200 }, signal: timeout
  }).then(async (response) => {
    if (!response.ok) throw new Error("Gold data HTTP " + response.status);
    return response.json() as Promise<{
      price_date?: string;
      last_updated?: string;
      prices?: GoldPrice[];
      attribution?: { url?: string };
    }>;
  });

  const [fxResult, goldResult] = await Promise.allSettled([fxCurrentPromise, goldPromise]);

  let usd: null | {
    rate: number; date: string; previousRate: number | null; changePercent: number | null;
    direction: "up" | "down" | "flat" | "unknown"; source: string; sourceUrl: string;
  } = null;
  let gold: null | {
    name: string; buy: number; sell: number; changePercent: number | null;
    changeAmount: number | null; date: string; source: string; sourceUrl: string;
  } = null;
  const errors: string[] = [];

  if (fxResult.status === "fulfilled") {
    const current = fxResult.value.find((item) => item.base === "USD" && item.quote === "TRY");
    if (current && Number.isFinite(current.rate)) {
      let previousRate: number | null = null;
      try {
        const from = dateMinusDays(current.date, 12);
        const historyResponse = await fetch(
          `${FX_API}?from=${from}&to=${current.date}&base=USD&quotes=TRY`,
          { next: { revalidate: 3600 }, signal: timeout }
        );
        if (historyResponse.ok) {
          const history = await historyResponse.json() as FxRate[];
          const previous = history.filter((item) => item.date < current.date && Number.isFinite(item.rate)).at(-1);
          if (previous) previousRate = previous.rate;
        }
      } catch {
        // The current reference rate remains useful when the previous day is unavailable.
      }
      const changePercent = previousRate && previousRate > 0
        ? ((current.rate - previousRate) / previousRate) * 100
        : null;
      usd = {
        rate: current.rate,
        date: current.date,
        previousRate,
        changePercent,
        direction: changePercent === null ? "unknown" : changePercent > 0.005 ? "up" : changePercent < -0.005 ? "down" : "flat",
        source: "Frankfurter daily reference",
        sourceUrl: FX_CREDIT
      };
    } else errors.push("USD/TRY kuru henüz alınamadı.");
  } else errors.push("USD/TRY kuru servisine ulaşılamadı.");

  if (goldResult.status === "fulfilled") {
    const row = goldResult.value.prices?.find((item) => item.type === "gram_24k");
    if (row && Number.isFinite(row.sell)) {
      const change = Number.isFinite(row.change_percent) ? Number(row.change_percent) : null;
      gold = {
        name: row.name_tr || "24 Ayar Gram Altın",
        buy: Number(row.buy),
        sell: Number(row.sell),
        changePercent: change,
        changeAmount: Number.isFinite(row.change_amount) ? Number(row.change_amount) : null,
        date: goldResult.value.last_updated || goldResult.value.price_date || now.toISOString(),
        source: row.source || "BigPara",
        sourceUrl: goldResult.value.attribution?.url || GOLD_CREDIT
      };
    } else errors.push("Gram altın verisi henüz alınamadı.");
  } else errors.push("Gram altın servisine ulaşılamadı.");

  if (!usd && !gold) {
    return NextResponse.json({ error: "Piyasa verileri şu anda alınamıyor.", errors }, {
      status: 503, headers: { "Cache-Control": "no-store" }
    });
  }

  return NextResponse.json({
    updatedAt: now.toISOString(),
    usd,
    gold,
    errors
  }, {
    headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800" }
  });
}
