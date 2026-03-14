import { NextResponse } from "next/server";
import { z } from "zod";
import { buildPaymentTx } from "@/lib/payments";

export const dynamic = "force-dynamic";

const schema = z.object({ userWallet: z.string().min(32) });

export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json());
    const result = await buildPaymentTx(body.userWallet);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create invoice" },
      { status: 400 }
    );
  }
}
