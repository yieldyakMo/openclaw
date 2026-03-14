import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

const schema = z.object({
  userWallet: z.string().min(32),
  amount: z.number().int().positive(),
  memo: z.number().int().positive(),
  startTime: z.number().int().positive(),
  endTime: z.number().int().positive(),
});

export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json());
    const paid = await verifyPayment(body);
    return NextResponse.json({ paid });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Verification failed" },
      { status: 400 }
    );
  }
}
