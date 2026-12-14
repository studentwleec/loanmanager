import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";

import { getCurrentUser } from "@/lib/auth";
import { getPayment } from "@/lib/data/payments";
import { getSettings } from "@/lib/data/settings";
import { ReceiptDocument } from "@/lib/pdf/receipt-document";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { id } = await params;
  const [payment, settings] = await Promise.all([getPayment(id), getSettings()]);

  if (!payment) {
    return NextResponse.json({ error: "Recibo no encontrado" }, { status: 404 });
  }

  const buffer = await renderToBuffer(
    <ReceiptDocument settings={settings} payment={payment} />,
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${payment.payment_code}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
