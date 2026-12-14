import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";

import { getCurrentUser } from "@/lib/auth";
import { getReportsData } from "@/lib/data/reports";
import { getSettings } from "@/lib/data/settings";
import { ReportDocument } from "@/lib/pdf/report-document";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const url = new URL(request.url);
  const [settings, data] = await Promise.all([
    getSettings(),
    getReportsData({
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      group: url.searchParams.get("group") ?? undefined,
    }),
  ]);

  const buffer = await renderToBuffer(
    <ReportDocument settings={settings} data={data} generatedBy={user.full_name} />,
  );

  const filename = `reporte-${data.from}-a-${data.to}.pdf`;

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
