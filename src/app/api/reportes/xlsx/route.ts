import { NextResponse } from "next/server";
import ExcelJS from "exceljs";

import { getCurrentUser } from "@/lib/auth";
import { getReportsData } from "@/lib/data/reports";
import { getSettings } from "@/lib/data/settings";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";

const HEADER_FILL = "FF0F1B2D";
const BRAND_FILL = "FF2559EB";

function styleHeader(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = { bottom: { style: "thin", color: { argb: "FF2559EB" } } };
  });
  row.height = 20;
}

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

  const wb = new ExcelJS.Workbook();
  wb.creator = settings.business_name;
  wb.created = new Date();

  const summary = wb.addWorksheet("Resumen");
  summary.columns = [
    { key: "concept", width: 38 },
    { key: "value", width: 22, style: { numFmt: '"$"#,##0.00' } },
  ];
  summary.addRow([`Reporte de ${settings.business_name}`]).font = {
    bold: true,
    size: 14,
  };
  summary.addRow([`Período: ${data.from} al ${data.to}`]).font = { size: 10 };
  summary.addRow([`Generado por: ${user.full_name}`]).font = { size: 10 };
  summary.addRow([]);

  const summaryHeader = summary.addRow(["Concepto", "Valor"]);
  styleHeader(summaryHeader);

  const rows: [string, string | number][] = [
    ["Cobros recibidos", Number(data.pnl.payments_collected)],
    ["Capital recuperado", Number(data.pnl.capital_recovered)],
    ["Ganancia reconocida", Number(data.pnl.profit_earned)],
    ["Ingreso por contrato", Number(data.pnl.contract_income)],
    ["Otros ingresos", Number(data.pnl.other_income)],
    ["Gastos", Number(data.pnl.expenses)],
    ["Resultado neto", Number(data.pnl.net_income)],
    ["Desembolsos", Number(data.pnl.disbursements)],
    ["Aportes de capital", Number(data.pnl.capital_injections)],
    ["Caja neta", Number(data.pnl.net_cash)],
    ["Préstamos activos", data.loans.active],
    ["Préstamos pagados", data.loans.paid],
    ["Préstamos renovados", data.loans.settled],
    ["Capital activo", Number(data.loans.capitalActive)],
    ["Balance por cobrar", Number(data.loans.pendingBalance)],
    ["Renovaciones", data.renewalsCount],
  ];

  for (const [label, value] of rows) {
    const row = summary.addRow([label, value]);
    if (label === "Resultado neto" || label === "Caja neta") {
      row.font = { bold: true };
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F6FB" } };
      });
    }
  }

  const payments = wb.addWorksheet("Cobros");
  payments.columns = [
    { header: "Período", key: "period", width: 14 },
    { header: "Cantidad de pagos", key: "count", width: 18 },
    { header: "Total cobrado", key: "total", width: 16, style: { numFmt: '"$"#,##0.00' } },
    { header: "Capital", key: "capital", width: 16, style: { numFmt: '"$"#,##0.00' } },
    { header: "Ganancia", key: "profit", width: 16, style: { numFmt: '"$"#,##0.00' } },
  ];
  styleHeader(payments.getRow(1));
  for (const row of data.payments) {
    payments.addRow({
      period: row.period,
      count: Number(row.payments_count),
      total: Number(row.total),
      capital: Number(row.capital),
      profit: Number(row.profit),
    });
  }
  const paymentsTotal = payments.addRow({
    period: "TOTAL",
    count: data.totals.payments,
    total: Number(data.totals.collected),
    capital: Number(data.totals.capital),
    profit: Number(data.totals.profit),
  });
  paymentsTotal.font = { bold: true };

  const collectors = wb.addWorksheet("Cobradores");
  collectors.columns = [
    { header: "Cobrador", key: "name", width: 30 },
    { header: "Pagos", key: "count", width: 10 },
    { header: "Cobrado", key: "collected", width: 16, style: { numFmt: '"$"#,##0.00' } },
    { header: "Ganancia", key: "profit", width: 16, style: { numFmt: '"$"#,##0.00' } },
    { header: "Préstamos activos", key: "active", width: 16 },
    { header: "Balance pendiente", key: "balance", width: 18, style: { numFmt: '"$"#,##0.00' } },
  ];
  styleHeader(collectors.getRow(1));
  for (const row of data.collectors) {
    collectors.addRow({
      name: row.collector_name,
      count: Number(row.payments_count),
      collected: Number(row.collected),
      profit: Number(row.profit),
      active: Number(row.active_loans),
      balance: Number(row.pending_balance),
    });
  }

  const expenses = wb.addWorksheet("Gastos");
  expenses.columns = [
    { header: "Fecha", key: "date", width: 14 },
    { header: "Categoría", key: "category", width: 16 },
    { header: "Descripción", key: "description", width: 38 },
    { header: "Método", key: "method", width: 16 },
    { header: "Registró", key: "created", width: 24 },
    { header: "Monto", key: "amount", width: 16, style: { numFmt: '"$"#,##0.00' } },
    { header: "Estado", key: "status", width: 12 },
  ];
  styleHeader(expenses.getRow(1));
  for (const row of data.expenses) {
    const added = expenses.addRow({
      date: row.expense_date,
      category: row.category,
      description: row.description,
      method: PAYMENT_METHOD_LABEL[row.method] ?? row.method,
      created: row.created_by_name ?? "",
      amount: Number(row.amount),
      status: row.is_voided ? "Anulado" : "Válido",
    });
    if (row.is_voided) {
      added.font = { strike: true, color: { argb: "FFB91C1C" } };
    }
  }

  summary.getCell("A1").font = { bold: true, size: 14, color: { argb: BRAND_FILL } };

  const buffer = await wb.xlsx.writeBuffer();
  const filename = `reporte-${data.from}-a-${data.to}.xlsx`;

  return new NextResponse(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
